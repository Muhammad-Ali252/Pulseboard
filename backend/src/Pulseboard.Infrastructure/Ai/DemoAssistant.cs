using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Pulseboard.Application.Ai;
using Pulseboard.Application.Dtos;

namespace Pulseboard.Infrastructure.Ai;

/// <summary>
/// Used automatically when no Anthropic API key is configured. Simple keyword rules pick one of the same
/// analytics tools, and the answer is the tool's own headline, so every number is real and nothing costs money.
/// </summary>
public partial class DemoAssistant(AnalyticsTools tools) : IAiAssistant
{
    public string Mode => "demo";

    /// <summary>Words that ask for a month-by-month split (not just a period like "this month").</summary>
    private static readonly string[] Monthly = ["by month", "monthly", "per month", "each month", "every month", "trend", "growth", "grow", "over time", "change"];

    public async Task<AiAnswer> AskAsync(string question, DateTime today, CancellationToken ct = default)
    {
        var (tool, input) = Route(question, today);
        var result = await tools.ExecuteAsync(tool, input, today, ct);
        return new AiAnswer(result.Headline, result.Chart, [new ToolCallDto(tool, result.Summary)]);
    }

    /// <summary>Picks a tool and its input from keywords. Public so the routing can be unit tested.</summary>
    public static (string Tool, JsonObject Input) Route(string question, DateTime today)
    {
        today = today.Date;
        var q = question.ToLowerInvariant();
        bool Has(params string[] words) => words.Any(q.Contains);
        var byMonth = Has(Monthly);
        var input = new JsonObject();
        var (from, to) = Period(q, today);
        void AddRange()
        {
            if (from is not null) input["from"] = Day(from.Value);
            if (to is not null) input["to"] = Day(to.Value);
        }

        if (Has("churn", "cancel", "lost", "lose", "left us", "leaving"))
        {
            input["group_by"] = "status";
            return (AnalyticsTools.Customers, input);
        }

        var n = TopN().Match(q);
        if (n.Success || (Has("top", "best", "biggest", "largest", "highest", "most valuable") && Has("customer", "client", "account", "compan")))
        {
            input["limit"] = n.Success ? int.Parse(n.Groups[1].Value, CultureInfo.InvariantCulture) : 5;
            AddRange();
            return (AnalyticsTools.TopCustomers, input);
        }

        if (Has("order", "refund", "failed", "pending", "payment", "invoice"))
        {
            AddRange();
            return (AnalyticsTools.OrderStats, input);
        }

        if (Has("customer", "client", "signup", "sign up", "signed up", "subscriber") && !Has("revenue", "sales", "earn", "income"))
        {
            input["group_by"] = Has("country", "countries", "where", "region") ? "country"
                : Has("status", "active", "trial") ? "status"
                : byMonth || Has("new", "signup", "sign up", "signed up") ? "signup_month"
                : "plan";
            return (AnalyticsTools.Customers, input);
        }

        input["group_by"] = Has("plan") ? "plan"
            : Has("country", "countries", "region") ? "country"
            : byMonth ? "month"
            : "none";
        if (input["group_by"]!.GetValue<string>() == "month" && from is null)
            from = new DateTime(today.Year, today.Month, 1, 0, 0, 0, today.Kind).AddMonths(-11);
        AddRange();
        return (AnalyticsTools.Revenue, input);
    }

    /// <summary>Understands "last N days/weeks/months", "this/last month", "this/last year". Null means the tool's default.</summary>
    private static (DateTime? From, DateTime? To) Period(string q, DateTime today)
    {
        var m = LastN().Match(q);
        if (m.Success)
        {
            var n = Math.Clamp(int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture), 1, 1825);
            return m.Groups[2].Value switch
            {
                "day" => (today.AddDays(1 - n), today),
                "week" => (today.AddDays(1 - 7 * n), today),
                "year" => (today.AddYears(-n).AddDays(1), today),
                _ => (today.AddMonths(-n).AddDays(1), today),
            };
        }
        var monthStart = new DateTime(today.Year, today.Month, 1, 0, 0, 0, today.Kind);
        if (q.Contains("this month")) return (monthStart, today);
        if (q.Contains("last month")) return (monthStart.AddMonths(-1), monthStart.AddDays(-1));
        if (q.Contains("this year")) return (new DateTime(today.Year, 1, 1, 0, 0, 0, today.Kind), today);
        if (q.Contains("last year")) return (new DateTime(today.Year - 1, 1, 1, 0, 0, 0, today.Kind), new DateTime(today.Year - 1, 12, 31, 0, 0, 0, today.Kind));
        if (q.Contains("this week") || q.Contains("last week")) return (today.AddDays(-6), today);
        return (null, null);
    }

    private static string Day(DateTime d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    [GeneratedRegex(@"(\d{1,4})\s*(day|week|month|year)s?")]
    private static partial Regex LastN();

    [GeneratedRegex(@"top\s*(\d{1,2})")]
    private static partial Regex TopN();
}
