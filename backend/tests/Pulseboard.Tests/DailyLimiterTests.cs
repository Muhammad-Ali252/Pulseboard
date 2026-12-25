using Pulseboard.Infrastructure.Ai;

namespace Pulseboard.Tests;

public class DailyLimiterTests
{
    private static readonly DateTime Day = new(2026, 12, 25);

    [Fact]
    public void Blocks_a_user_after_their_daily_limit_but_not_other_users()
    {
        var limiter = new DailyLimiter(perKeyLimit: 2, globalLimit: 100, today: () => Day);

        Assert.True(limiter.TryConsume("user:1"));
        Assert.True(limiter.TryConsume("user:1"));
        Assert.False(limiter.TryConsume("user:1"));
        Assert.Equal(0, limiter.Remaining("user:1"));

        Assert.True(limiter.TryConsume("user:2"));
        Assert.Equal(1, limiter.Remaining("user:2"));
    }

    [Fact]
    public void Global_limit_stops_everyone()
    {
        var limiter = new DailyLimiter(perKeyLimit: 10, globalLimit: 2, today: () => Day);

        Assert.True(limiter.TryConsume("user:1"));
        Assert.True(limiter.TryConsume("user:2"));
        Assert.False(limiter.TryConsume("user:3"));
        Assert.Equal(0, limiter.Remaining("user:3"));
    }

    [Fact]
    public void Counts_reset_the_next_day()
    {
        var today = Day;
        var limiter = new DailyLimiter(perKeyLimit: 1, globalLimit: 1, today: () => today);

        Assert.True(limiter.TryConsume("user:1"));
        Assert.False(limiter.TryConsume("user:1"));

        today = Day.AddDays(1);
        Assert.Equal(1, limiter.Remaining("user:1"));
        Assert.True(limiter.TryConsume("user:1"));
    }

    [Fact]
    public void A_refund_gives_the_question_back()
    {
        var limiter = new DailyLimiter(perKeyLimit: 1, globalLimit: 5, today: () => Day);

        Assert.True(limiter.TryConsume("user:1"));
        limiter.Refund("user:1");

        Assert.Equal(1, limiter.Remaining("user:1"));
        Assert.True(limiter.TryConsume("user:1"));
    }

    [Fact]
    public void Refund_without_a_question_does_nothing()
    {
        var limiter = new DailyLimiter(perKeyLimit: 2, globalLimit: 5, today: () => Day);
        limiter.Refund("user:9");
        Assert.Equal(2, limiter.Remaining("user:9"));
    }
}
