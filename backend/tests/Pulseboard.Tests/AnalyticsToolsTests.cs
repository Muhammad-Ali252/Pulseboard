using System.Text.Json;
using System.Text.Json.Nodes;
using Pulseboard.Application.Ai;
using Pulseboard.Tests.Support;

namespace Pulseboard.Tests;

public class AnalyticsToolsTests
{
    private static readonly DateTime Today = TestDb.Today;
    private static AnalyticsTools Tools(TestDb db) => new(db);

    /// <summary>Reads a property of the anonymous Data object the same way the model sees it: as JSON.</summary>
    private static JsonElement Json(ToolResult r) => JsonSerializer.SerializeToElement(r.Data);

    [Fact]
    public async Task Revenue_uses_the_last_90_days_and_counts_only_paid_orders()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Revenue, null, Today);
        var data = Json(r);

        Assert.Equal(982m, data.GetProperty("totalRevenue").GetDecimal());
        Assert.Equal(8, data.GetProperty("paidOrders").GetInt32());
        Assert.Equal("2026-09-27", data.GetProperty("period").GetProperty("from").GetString());
        Assert.Equal("2026-12-25", data.GetProperty("period").GetProperty("to").GetString());
        Assert.Null(r.Chart);
        Assert.Contains("$982", r.Headline);
    }

    [Fact]
    public async Task Revenue_by_month_fills_empty_months_and_adds_up_to_the_total()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Revenue, new JsonObject { ["group_by"] = "month" }, Today);

        Assert.Equal("line", r.Chart!.Type);
        Assert.Equal(new[] { "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026" }, r.Chart.Labels);
        Assert.Equal(new[] { 0m, 178m, 227m, 577m }, r.Chart.Values);
        Assert.Equal(982m, r.Chart.Values.Sum());
    }

    [Fact]
    public async Task Revenue_by_plan_is_sorted_largest_first()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Revenue, new JsonObject { ["group_by"] = "plan" }, Today);

        Assert.Equal(new[] { "Enterprise", "Business", "Pro", "Starter" }, r.Chart!.Labels);
        Assert.Equal(new[] { 399m, 387m, 196m, 0m }, r.Chart.Values);
    }

    [Fact]
    public async Task Revenue_by_country_keeps_orders_of_deleted_customers_as_unknown()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Revenue, new JsonObject { ["group_by"] = "country" }, Today);

        Assert.Equal(new[] { "Germany", "United States", "Pakistan", "Unknown (deleted customer)" }, r.Chart!.Labels);
        Assert.Equal(new[] { 399m, 387m, 147m, 49m }, r.Chart.Values);
    }

    [Fact]
    public async Task Customers_by_status_reports_churn_as_a_snapshot()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Customers, new JsonObject { ["group_by"] = "status" }, Today);
        var data = Json(r);

        Assert.Equal(new[] { "Active", "Trial", "Churned" }, r.Chart!.Labels);
        Assert.Equal(new[] { 3m, 1m, 1m }, r.Chart.Values);
        Assert.Equal(20m, data.GetProperty("churnRatePercent").GetDecimal());
        Assert.Equal(577m, data.GetProperty("monthlyRecurringRevenueUsd").GetDecimal());
        Assert.Equal(19m, data.GetProperty("lostMonthlyRevenueFromChurnUsd").GetDecimal());
        Assert.Contains("snapshot", data.GetProperty("churnNote").GetString());
    }

    [Fact]
    public async Task Customers_can_be_limited_to_a_signup_range()
    {
        var input = new JsonObject { ["group_by"] = "country", ["signed_up_from"] = "2026-11-01", ["signed_up_to"] = "2026-12-25" };
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Customers, input, Today);

        Assert.Equal(2, Json(r).GetProperty("totalCustomers").GetInt32()); // Delta (Nov 20) and Echo (Dec 1)
        Assert.Equal(new[] { "Germany", "Pakistan" }, r.Chart!.Labels);
    }

    [Fact]
    public async Task Order_stats_count_every_status_in_the_range()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.OrderStats, null, Today);
        var data = Json(r);

        Assert.Equal(11, data.GetProperty("totalOrders").GetInt32());
        Assert.Equal(new[] { "Paid", "Pending", "Failed", "Refunded" }, r.Chart!.Labels);
        Assert.Equal(new[] { 8m, 1m, 1m, 1m }, r.Chart.Values);
        Assert.Equal(129m, data.GetProperty("refundedAmount").GetDecimal());
        Assert.Equal(122.75m, data.GetProperty("averagePaidOrder").GetDecimal());
        Assert.Equal(11.1m, data.GetProperty("refundRatePercent").GetDecimal());
        Assert.Equal(2, data.GetProperty("newCustomers").GetInt32());
    }

    [Fact]
    public async Task Top_customers_are_ranked_by_paid_revenue_and_respect_the_limit()
    {
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.TopCustomers, new JsonObject { ["limit"] = 2 }, Today);

        Assert.Equal(new[] { "Delta LLC", "Beta Ltd" }, r.Chart!.Labels);
        Assert.Equal(new[] { 399m, 387m }, r.Chart.Values);
    }

    [Theory]
    [InlineData(9999, 10)]
    [InlineData(-3, 1)]
    [InlineData(0, 1)]
    [InlineData(4, 4)]
    public void Limit_is_clamped_between_1_and_10(int given, int expected) =>
        Assert.Equal(expected, AnalyticsTools.ParseLimit(JsonValue.Create(given), 5));

    [Fact]
    public void Limit_also_accepts_text_and_decimals_and_falls_back_on_garbage()
    {
        Assert.Equal(3, AnalyticsTools.ParseLimit(JsonValue.Create("3"), 5));
        Assert.Equal(7, AnalyticsTools.ParseLimit(JsonNode.Parse("6.6"), 5));
        Assert.Equal(5, AnalyticsTools.ParseLimit(JsonValue.Create("ten"), 5));
        Assert.Equal(5, AnalyticsTools.ParseLimit(null, 5));
    }

    [Fact]
    public async Task Bad_input_falls_back_to_safe_defaults_and_never_changes_data()
    {
        var db = new TestDb();
        var input = new JsonObject { ["group_by"] = "DROP TABLE Customers", ["from"] = "not a date", ["to"] = "25/12/2026", ["limit"] = 9999 };

        var revenue = await Tools(db).ExecuteAsync(AnalyticsTools.Revenue, input, Today);
        var top = await Tools(db).ExecuteAsync(AnalyticsTools.TopCustomers, input, Today);
        var customers = await Tools(db).ExecuteAsync(AnalyticsTools.Customers, input, Today);

        Assert.Null(revenue.Chart);                                     // unknown group_by -> "none"
        Assert.Equal("2026-09-27", Json(revenue).GetProperty("period").GetProperty("from").GetString());
        Assert.Equal(4, top.Chart!.Labels.Count);                       // limit clamped to 10, only 4 customers paid
        Assert.Equal(new[] { "Starter", "Pro", "Business", "Enterprise" }, customers.Chart!.Labels); // falls back to "plan"
        Assert.Equal(5, db.CustomerRows.Count);
        Assert.Equal(12, db.OrderRows.Count);
        Assert.Equal(0, db.SaveCalls);
    }

    [Fact]
    public void Dates_must_be_yyyy_mm_dd_and_stay_between_five_years_ago_and_today()
    {
        Assert.Null(AnalyticsTools.ParseDateOrNull(JsonValue.Create("2026/12/01"), Today));
        Assert.Null(AnalyticsTools.ParseDateOrNull(JsonValue.Create(20261201), Today));
        Assert.Equal(new DateTime(2026, 12, 1), AnalyticsTools.ParseDateOrNull(JsonValue.Create("2026-12-01"), Today));
        Assert.Equal(Today, AnalyticsTools.ParseDateOrNull(JsonValue.Create("2030-01-01"), Today));
        Assert.Equal(Today.AddYears(-5), AnalyticsTools.ParseDateOrNull(JsonValue.Create("1999-01-01"), Today));
    }

    [Fact]
    public async Task A_reversed_range_is_swapped()
    {
        var input = new JsonObject { ["from"] = "2026-12-25", ["to"] = "2026-09-27" };
        var r = await Tools(new TestDb()).ExecuteAsync(AnalyticsTools.Revenue, input, Today);
        Assert.Equal(982m, Json(r).GetProperty("totalRevenue").GetDecimal());
    }

    [Fact]
    public void Group_by_only_accepts_listed_values()
    {
        Assert.Equal("month", AnalyticsTools.ParseChoice(JsonValue.Create(" Month "), AnalyticsTools.RevenueGroups, "none"));
        Assert.Equal("none", AnalyticsTools.ParseChoice(JsonValue.Create("status; drop"), AnalyticsTools.RevenueGroups, "none"));
        Assert.Equal("none", AnalyticsTools.ParseChoice(JsonValue.Create(5), AnalyticsTools.RevenueGroups, "none"));
    }

    [Fact]
    public async Task Unknown_tool_is_rejected()
    {
        var ex = await Assert.ThrowsAsync<ArgumentException>(() => Tools(new TestDb()).ExecuteAsync("delete_everything", null, Today));
        Assert.Contains("Unknown tool", ex.Message);
    }

    [Fact]
    public void There_are_exactly_four_read_only_tools()
    {
        Assert.Equal(new[] { AnalyticsTools.Revenue, AnalyticsTools.Customers, AnalyticsTools.OrderStats, AnalyticsTools.TopCustomers },
            AnalyticsTools.Definitions.Select(d => d.Name).ToArray());
    }
}
