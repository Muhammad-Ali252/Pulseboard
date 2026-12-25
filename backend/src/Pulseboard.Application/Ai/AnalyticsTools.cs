using System.Globalization;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Ai;

/// <summary>Result of one tool: Data goes to the model as JSON, Chart and Summary go to the UI,
/// Headline is a plain sentence with the key numbers (used as the answer in demo mode).</summary>
public record ToolResult(object Data, ChartSpecDto? Chart, string Summary, string Headline);

public record ToolParameter(string Name, string Type, string Description, IReadOnlyList<string>? Allowed = null);

public record ToolDefinition(string Name, string Description, IReadOnlyList<ToolParameter> Parameters);

/// <summary>
/// The ONLY way the AI can read data: four fixed, read-only queries over our own entities.
/// The model never writes SQL and never sees tables; it picks a tool and gets the JSON result back.
/// Everything that comes from the model is validated here: unknown values fall back to a default,
/// dates are parsed strictly and kept inside a sane window, and limits are clamped.
/// </summary>
public class AnalyticsTools(IAppDbContext db)
{
    public const string Revenue = "get_revenue";
    public const string Customers = "get_customers";
    public const string OrderStats = "get_order_stats";
    public const string TopCustomers = "top_customers";

    public static readonly string[] RevenueGroups = ["none", "month", "plan", "country"];
    public static readonly string[] CustomerGroups = ["plan", "country", "status", "signup_month"];
    public const int MaxLimit = 10;
    private const int MaxYearsBack = 5;

    public static IReadOnlyList<ToolDefinition> Definitions { get; } =
    [
        new(Revenue,
            "Paid revenue (orders with status Paid) in a date range, in US dollars. Optionally grouped by month, by the plan that was billed, or by customer country.",
            [
                new("from", "string", "Start date, YYYY-MM-DD. Default: 89 days before today."),
                new("to", "string", "End date (inclusive), YYYY-MM-DD. Default: today."),
                new("group_by", "string", "How to split the total.", RevenueGroups),
            ]),
        new(Customers,
            "Number of customers and their monthly recurring revenue (MRR), grouped by plan, country, status (Active, Trial, Churned) or signup month. " +
            "Also returns the churn rate. Churn is a current snapshot: the data has no churn dates, only each customer's current status.",
            [
                new("group_by", "string", "How to split the customers.", CustomerGroups),
                new("signed_up_from", "string", "Optional: only customers who signed up on or after this date, YYYY-MM-DD."),
                new("signed_up_to", "string", "Optional: only customers who signed up on or before this date, YYYY-MM-DD."),
            ]),
        new(OrderStats,
            "Order statistics for a date range: number of orders and amount per status (Paid, Pending, Failed, Refunded), " +
            "average paid order, refund rate, failed payment rate and how many new customers signed up in the range.",
            [
                new("from", "string", "Start date, YYYY-MM-DD. Default: 89 days before today."),
                new("to", "string", "End date (inclusive), YYYY-MM-DD. Default: today."),
            ]),
        new(TopCustomers,
            "Customers with the highest paid revenue in a date range.",
            [
                new("from", "string", "Start date, YYYY-MM-DD. Default: 89 days before today."),
                new("to", "string", "End date (inclusive), YYYY-MM-DD. Default: today."),
                new("limit", "integer", "How many customers, 1 to 10. Default 5."),
            ]),
    ];

    public static bool IsKnown(string name) => Definitions.Any(d => d.Name == name);

    // ---------------------------------------------------------------------------------------------
    // Dispatcher: the input comes from the model (or the demo router), so every value is validated.
    // ---------------------------------------------------------------------------------------------
    public Task<ToolResult> ExecuteAsync(string name, JsonNode? input, DateTime today, CancellationToken ct = default)
    {
        today = today.Date;
        var args = input as JsonObject ?? new JsonObject();
        return name switch
        {
            Revenue => RevenueAsync(
                ParseDate(args["from"], today, today.AddDays(-89)), ParseDate(args["to"], today, today),
                ParseChoice(args["group_by"], RevenueGroups, "none"), ct),
            Customers => CustomersAsync(
                ParseChoice(args["group_by"], CustomerGroups, "plan"),
                ParseDateOrNull(args["signed_up_from"], today), ParseDateOrNull(args["signed_up_to"], today), today, ct),
            OrderStats => OrderStatsAsync(
                ParseDate(args["from"], today, today.AddDays(-89)), ParseDate(args["to"], today, today), ct),
            TopCustomers => TopCustomersAsync(
                ParseDate(args["from"], today, today.AddDays(-89)), ParseDate(args["to"], today, today),
                ParseLimit(args["limit"], 5), ct),
            _ => throw new ArgumentException($"Unknown tool '{name}'."),
        };
    }

    // ---------------------------------------------------------------------------------------------
    // Tools
    // ---------------------------------------------------------------------------------------------
    public async Task<ToolResult> RevenueAsync(DateTime from, DateTime to, string groupBy, CancellationToken ct = default)
    {
        (from, to) = Ordered(from, to);
        var end = to.AddDays(1);
        var paid = await db.Orders.AsNoTracking()
            .Where(o => o.Status == OrderStatus.Paid && o.CreatedAt >= from && o.CreatedAt < end)
            .Select(o => new { o.Amount, o.CreatedAt, o.Plan, o.CustomerId })
            .ToListAsync(ct);

        var period = Period(from, to);
        var total = paid.Sum(o => o.Amount);
        var headline = $"Paid revenue from {Day(from)} to {Day(to)} was {Usd(total)} from {paid.Count} paid orders.";

        List<(string Name, decimal Revenue, int Orders)> groups;
        string chartType = "bar";
        switch (groupBy)
        {
            case "month":
                chartType = "line";
                groups = Months(from, to)
                    .Select(m => (Month(m), paid.Where(o => SameMonth(o.CreatedAt, m)).Sum(o => o.Amount), paid.Count(o => SameMonth(o.CreatedAt, m))))
                    .ToList();
                break;
            case "plan":
                groups = Enum.GetValues<Plan>()
                    .Select(p => (p.ToString(), paid.Where(o => o.Plan == p).Sum(o => o.Amount), paid.Count(o => o.Plan == p)))
                    .OrderByDescending(g => g.Item2).ToList();
                break;
            case "country":
                var countries = await db.Customers.AsNoTracking().Select(c => new { c.Id, c.Country }).ToListAsync(ct);
                var byId = countries.ToDictionary(c => c.Id, c => c.Country);
                groups = paid
                    .GroupBy(o => o.CustomerId is int id && byId.TryGetValue(id, out var country) ? country : "Unknown (deleted customer)")
                    .Select(g => (g.Key, g.Sum(o => o.Amount), g.Count()))
                    .OrderByDescending(g => g.Item2).ThenBy(g => g.Item1).ToList();
                break;
            default:
                return new ToolResult(
                    new { period, currency = "USD", totalRevenue = total, paidOrders = paid.Count },
                    null, $"total revenue, {Day(from)} to {Day(to)}", headline);
        }

        if (groupBy != "month" && groups.Count > 0 && groups[0].Revenue > 0)
            headline += $" The largest share was {groups[0].Name} with {Usd(groups[0].Revenue)}.";
        return new ToolResult(
            new { period, currency = "USD", totalRevenue = total, paidOrders = paid.Count, groupedBy = groupBy, groups = groups.Select(g => new { name = g.Name, revenue = g.Revenue, orders = g.Orders }) },
            new ChartSpecDto(chartType, $"Revenue by {Label(groupBy)}", groups.Select(g => g.Name).ToList(), groups.Select(g => g.Revenue).ToList(), "usd"),
            $"revenue by {Label(groupBy)}, {Day(from)} to {Day(to)}", headline);
    }

    public async Task<ToolResult> CustomersAsync(string groupBy, DateTime? signedFrom, DateTime? signedTo, DateTime today, CancellationToken ct = default)
    {
        today = today.Date;
        if (groupBy == "signup_month" && signedFrom is null)
            signedFrom = new DateTime(today.Year, today.Month, 1, 0, 0, 0, today.Kind).AddMonths(-11);
        if (signedFrom is not null && signedTo is not null && signedFrom > signedTo)
            (signedFrom, signedTo) = (signedTo, signedFrom);

        var q = db.Customers.AsNoTracking();
        if (signedFrom is { } f) q = q.Where(c => c.CreatedAt >= f);
        if (signedTo is { } t) { var end = t.AddDays(1); q = q.Where(c => c.CreatedAt < end); }
        var list = await q.Select(c => new { c.Plan, c.Country, c.Status, c.CreatedAt }).ToListAsync(ct);

        static decimal Mrr(CustomerStatus s, Plan p) => s == CustomerStatus.Active ? PlanPricing.MonthlyPrice(p) : 0m;
        var churned = list.Where(c => c.Status == CustomerStatus.Churned).ToList();
        var churnRate = list.Count == 0 ? 0m : Math.Round(100m * churned.Count / list.Count, 1);
        var lostMrr = churned.Sum(c => PlanPricing.MonthlyPrice(c.Plan));
        var totalMrr = list.Sum(c => Mrr(c.Status, c.Plan));

        List<(string Name, int Count, decimal Mrr)> groups = groupBy switch
        {
            "country" => list.GroupBy(c => c.Country).Select(g => (g.Key, g.Count(), g.Sum(c => Mrr(c.Status, c.Plan))))
                .OrderByDescending(g => g.Item2).ThenBy(g => g.Item1).ToList(),
            "status" => Enum.GetValues<CustomerStatus>().Select(s => (s.ToString(), list.Count(c => c.Status == s), list.Where(c => c.Status == s).Sum(c => Mrr(c.Status, c.Plan)))).ToList(),
            "signup_month" => Months(signedFrom!.Value, signedTo ?? today)
                .Select(m => (Month(m), list.Count(c => SameMonth(c.CreatedAt, m)), list.Where(c => SameMonth(c.CreatedAt, m)).Sum(c => Mrr(c.Status, c.Plan)))).ToList(),
            _ => Enum.GetValues<Plan>().Select(p => (p.ToString(), list.Count(c => c.Plan == p), list.Where(c => c.Plan == p).Sum(c => Mrr(c.Status, c.Plan)))).ToList(),
        };

        var scope = signedFrom is null && signedTo is null ? "all customers"
            : $"customers who signed up {(signedFrom is { } a ? $"from {Day(a)}" : "")}{(signedFrom is not null && signedTo is not null ? " " : "")}{(signedTo is { } b ? $"to {Day(b)}" : "")}".Trim();
        var active = list.Count(c => c.Status == CustomerStatus.Active);
        var trial = list.Count(c => c.Status == CustomerStatus.Trial);
        var headline = $"{Cap(scope)}: {list.Count} in total ({active} active, {trial} on trial, {churned.Count} churned), MRR {Usd(totalMrr)}, churn rate {churnRate.ToString("0.#", CultureInfo.InvariantCulture)}%.";
        if (groupBy is "plan" or "country" && groups.Count > 0 && groups.Max(g => g.Count) > 0)
        {
            var top = groups.OrderByDescending(g => g.Count).First();
            headline += $" The largest group is {top.Name} with {top.Count}.";
        }

        return new ToolResult(
            new
            {
                scope,
                totalCustomers = list.Count,
                activeCustomers = active,
                trialCustomers = trial,
                churnedCustomers = churned.Count,
                monthlyRecurringRevenueUsd = totalMrr,
                churnRatePercent = churnRate,
                lostMonthlyRevenueFromChurnUsd = lostMrr,
                churnNote = "Churn is a current snapshot (churned customers / all customers in scope). There are no churn dates, so churn cannot be split by period.",
                groupedBy = groupBy,
                groups = groups.Select(g => new { name = g.Name, customers = g.Count, mrrUsd = g.Mrr }),
            },
            new ChartSpecDto(groupBy == "signup_month" ? "line" : "bar", $"Customers by {Label(groupBy)}", groups.Select(g => g.Name).ToList(), groups.Select(g => (decimal)g.Count).ToList(), "count"),
            $"customers by {Label(groupBy)}, {scope}", headline);
    }

    public async Task<ToolResult> OrderStatsAsync(DateTime from, DateTime to, CancellationToken ct = default)
    {
        (from, to) = Ordered(from, to);
        var end = to.AddDays(1);
        var orders = await db.Orders.AsNoTracking()
            .Where(o => o.CreatedAt >= from && o.CreatedAt < end)
            .Select(o => new { o.Status, o.Amount })
            .ToListAsync(ct);
        var newCustomers = await db.Customers.AsNoTracking().CountAsync(c => c.CreatedAt >= from && c.CreatedAt < end, ct);

        var byStatus = Enum.GetValues<OrderStatus>()
            .Select(s => (Status: s, Count: orders.Count(o => o.Status == s), Amount: orders.Where(o => o.Status == s).Sum(o => o.Amount)))
            .ToList();
        int Count(OrderStatus s) => byStatus.First(x => x.Status == s).Count;
        decimal Amount(OrderStatus s) => byStatus.First(x => x.Status == s).Amount;

        var paid = Count(OrderStatus.Paid);
        var refunded = Count(OrderStatus.Refunded);
        var failed = Count(OrderStatus.Failed);
        var avgPaid = paid == 0 ? 0 : Math.Round(Amount(OrderStatus.Paid) / paid, 2);
        var refundRate = paid + refunded == 0 ? 0 : Math.Round(100m * refunded / (paid + refunded), 1);
        var failedRate = orders.Count == 0 ? 0 : Math.Round(100m * failed / orders.Count, 1);

        var headline = $"From {Day(from)} to {Day(to)} there were {orders.Count} orders: {paid} paid, {Count(OrderStatus.Pending)} pending, {failed} failed and {refunded} refunded " +
                       $"({Usd(Amount(OrderStatus.Refunded))} refunded). The average paid order was {Usd(avgPaid)} and {newCustomers} new customers signed up.";

        return new ToolResult(
            new
            {
                period = Period(from, to),
                currency = "USD",
                totalOrders = orders.Count,
                byStatus = byStatus.Select(s => new { status = s.Status.ToString(), orders = s.Count, amount = s.Amount }),
                paidRevenue = Amount(OrderStatus.Paid),
                averagePaidOrder = avgPaid,
                refundedAmount = Amount(OrderStatus.Refunded),
                refundRatePercent = refundRate,
                failedPaymentRatePercent = failedRate,
                newCustomers,
            },
            new ChartSpecDto("bar", "Orders by status", byStatus.Select(s => s.Status.ToString()).ToList(), byStatus.Select(s => (decimal)s.Count).ToList(), "count"),
            $"order stats, {Day(from)} to {Day(to)}", headline);
    }

    public async Task<ToolResult> TopCustomersAsync(DateTime from, DateTime to, int limit, CancellationToken ct = default)
    {
        (from, to) = Ordered(from, to);
        limit = Math.Clamp(limit, 1, MaxLimit);
        var end = to.AddDays(1);
        var paid = await db.Orders.AsNoTracking()
            .Where(o => o.Status == OrderStatus.Paid && o.CreatedAt >= from && o.CreatedAt < end)
            .Select(o => new { o.CustomerName, o.Amount })
            .ToListAsync(ct);

        var top = paid.GroupBy(o => o.CustomerName)
            .Select(g => new { company = g.Key, revenue = g.Sum(o => o.Amount), orders = g.Count() })
            .OrderByDescending(x => x.revenue).ThenBy(x => x.company)
            .Take(limit).ToList();

        var headline = top.Count == 0
            ? $"No paid orders from {Day(from)} to {Day(to)}."
            : $"The top customer from {Day(from)} to {Day(to)} was {top[0].company} with {Usd(top[0].revenue)} in paid revenue.";
        return new ToolResult(
            new { period = Period(from, to), currency = "USD", top },
            new ChartSpecDto("bar", "Top customers by revenue", top.Select(x => x.company).ToList(), top.Select(x => x.revenue).ToList(), "usd"),
            $"top {limit} customers, {Day(from)} to {Day(to)}", headline);
    }

    // ---------------------------------------------------------------------------------------------
    // Validation helpers (public so the tests can pin their behaviour)
    // ---------------------------------------------------------------------------------------------
    public static string ParseChoice(JsonNode? node, IReadOnlyCollection<string> allowed, string fallback)
    {
        var s = AsString(node)?.Trim().ToLowerInvariant();
        return s is not null && allowed.Contains(s) ? s : fallback;
    }

    public static DateTime ParseDate(JsonNode? node, DateTime today, DateTime fallback) => ParseDateOrNull(node, today) ?? fallback;

    /// <summary>Strict YYYY-MM-DD. Anything else is ignored; dates are kept between five years ago and today.</summary>
    public static DateTime? ParseDateOrNull(JsonNode? node, DateTime today)
    {
        var s = AsString(node)?.Trim();
        if (s is null || !DateTime.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)) return null;
        d = DateTime.SpecifyKind(d, today.Kind);
        var min = today.Date.AddYears(-MaxYearsBack);
        return d < min ? min : d > today.Date ? today.Date : d;
    }

    public static int ParseLimit(JsonNode? node, int fallback)
    {
        int value = fallback;
        if (node is JsonValue v)
        {
            if (v.TryGetValue<int>(out var i)) value = i;
            else if (v.TryGetValue<double>(out var dbl) && !double.IsNaN(dbl)) value = (int)Math.Clamp(Math.Round(dbl), int.MinValue, int.MaxValue);
            else if (v.TryGetValue<string>(out var str) && int.TryParse(str, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed)) value = parsed;
        }
        return Math.Clamp(value, 1, MaxLimit);
    }

    private static string? AsString(JsonNode? node) =>
        node is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

    private static (DateTime, DateTime) Ordered(DateTime a, DateTime b) => a <= b ? (a.Date, b.Date) : (b.Date, a.Date);
    private static object Period(DateTime from, DateTime to) => new { from = Day(from), to = Day(to) };
    private static string Day(DateTime d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static string Month(DateTime m) => m.ToString("MMM yyyy", CultureInfo.InvariantCulture);
    private static bool SameMonth(DateTime d, DateTime m) => d.Year == m.Year && d.Month == m.Month;
    private static string Usd(decimal v) => "$" + v.ToString("#,0.##", CultureInfo.InvariantCulture);
    private static string Cap(string s) => s.Length == 0 ? s : char.ToUpperInvariant(s[0]) + s[1..];
    private static string Label(string groupBy) => groupBy.Replace('_', ' ');

    private static IEnumerable<DateTime> Months(DateTime from, DateTime to)
    {
        var m = new DateTime(from.Year, from.Month, 1, 0, 0, 0, from.Kind);
        var last = new DateTime(to.Year, to.Month, 1, 0, 0, 0, to.Kind);
        for (var i = 0; m <= last && i < 12 * MaxYearsBack + 1; i++, m = m.AddMonths(1)) yield return m;
    }
}
