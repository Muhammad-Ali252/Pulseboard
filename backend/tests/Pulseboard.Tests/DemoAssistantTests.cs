using Pulseboard.Application.Ai;
using Pulseboard.Infrastructure.Ai;
using Pulseboard.Tests.Support;

namespace Pulseboard.Tests;

public class DemoAssistantTests
{
    [Theory]
    [InlineData("What is our churn?", AnalyticsTools.Customers, "status")]
    [InlineData("How many customers did we lose?", AnalyticsTools.Customers, "status")]
    [InlineData("Customers by country", AnalyticsTools.Customers, "country")]
    [InlineData("How many new customers signed up each month?", AnalyticsTools.Customers, "signup_month")]
    [InlineData("How many customers are on each plan?", AnalyticsTools.Customers, "plan")]
    [InlineData("Which plan earns the most revenue?", AnalyticsTools.Revenue, "plan")]
    [InlineData("How did revenue change month by month?", AnalyticsTools.Revenue, "month")]
    [InlineData("Revenue by country", AnalyticsTools.Revenue, "country")]
    [InlineData("What was our revenue?", AnalyticsTools.Revenue, "none")]
    public void Routes_questions_to_the_right_tool_and_grouping(string question, string tool, string groupBy)
    {
        var (t, input) = DemoAssistant.Route(question, TestDb.Today);
        Assert.Equal(tool, t);
        Assert.Equal(groupBy, input["group_by"]!.GetValue<string>());
    }

    [Fact]
    public void Routes_top_customer_questions_and_reads_the_number()
    {
        var (t, input) = DemoAssistant.Route("Who are our top 3 customers?", TestDb.Today);
        Assert.Equal(AnalyticsTools.TopCustomers, t);
        Assert.Equal(3, input["limit"]!.GetValue<int>());
    }

    [Fact]
    public void Routes_order_questions_and_understands_last_month()
    {
        var (t, input) = DemoAssistant.Route("How many refunds did we have last month?", TestDb.Today);
        Assert.Equal(AnalyticsTools.OrderStats, t);
        Assert.Equal("2026-11-01", input["from"]!.GetValue<string>());
        Assert.Equal("2026-11-30", input["to"]!.GetValue<string>());
    }

    [Fact]
    public void A_period_like_this_month_is_a_range_not_a_monthly_split()
    {
        var (t, input) = DemoAssistant.Route("What is our revenue this month?", TestDb.Today);
        Assert.Equal(AnalyticsTools.Revenue, t);
        Assert.Equal("none", input["group_by"]!.GetValue<string>());
        Assert.Equal("2026-12-01", input["from"]!.GetValue<string>());
    }

    [Fact]
    public void Understands_last_n_days()
    {
        var (_, input) = DemoAssistant.Route("Revenue in the last 30 days", TestDb.Today);
        Assert.Equal("2026-11-26", input["from"]!.GetValue<string>());
        Assert.Equal("2026-12-25", input["to"]!.GetValue<string>());
    }

    [Fact]
    public async Task Answers_with_real_numbers_from_the_tool()
    {
        var demo = new DemoAssistant(new AnalyticsTools(new TestDb()));

        var a = await demo.AskAsync("Who are our top customers?", TestDb.Today);

        Assert.Equal("demo", demo.Mode);
        Assert.Contains("Delta LLC", a.Answer);
        Assert.Contains("$399", a.Answer);
        Assert.Equal(AnalyticsTools.TopCustomers, Assert.Single(a.ToolCalls).Name);
        Assert.NotNull(a.Chart);
    }
}
