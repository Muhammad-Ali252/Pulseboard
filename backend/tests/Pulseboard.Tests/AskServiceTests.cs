using Pulseboard.Application.Ai;
using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;
using Pulseboard.Infrastructure.Ai;
using Pulseboard.Tests.Support;

namespace Pulseboard.Tests;

public class AskServiceTests
{
    private sealed class StubAssistant(Func<AiAnswer>? answer = null) : IAiAssistant
    {
        public string Mode => "claude";
        public int Calls { get; private set; }
        public Task<AiAnswer> AskAsync(string question, DateTime today, CancellationToken ct = default)
        {
            Calls++;
            return Task.FromResult((answer ?? (() => new AiAnswer("ok", null, [])))());
        }
    }

    private static DailyLimiter Limiter(int perUser = 3) => new(perUser, 100, () => TestDb.Today);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Empty_question_is_a_bad_request(string? question)
    {
        var stub = new StubAssistant();
        var ex = await Assert.ThrowsAsync<BadRequestException>(() => new AskService(stub, Limiter()).AskAsync(question, "user:1", TestDb.Today, default));
        Assert.Equal(400, ex.StatusCode);
        Assert.Equal(0, stub.Calls);
    }

    [Fact]
    public async Task Question_over_300_characters_is_a_bad_request_and_not_counted()
    {
        var limiter = Limiter();
        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            new AskService(new StubAssistant(), limiter).AskAsync(new string('a', AiLimits.MaxQuestionLength + 1), "user:1", TestDb.Today, default));
        Assert.Contains("300", ex.Message);
        Assert.Equal(3, limiter.Remaining("user:1"));
    }

    [Fact]
    public async Task Answer_includes_the_mode_and_the_questions_left()
    {
        var r = await new AskService(new StubAssistant(), Limiter()).AskAsync("  revenue?  ", "user:1", TestDb.Today, default);
        Assert.Equal("ok", r.Answer);
        Assert.Equal("claude", r.Mode);
        Assert.Equal(2, r.RemainingToday);
    }

    [Fact]
    public async Task Limit_reached_is_a_429()
    {
        var service = new AskService(new StubAssistant(), Limiter(perUser: 1));
        await service.AskAsync("one", "user:1", TestDb.Today, default);

        var ex = await Assert.ThrowsAsync<AiLimitReachedException>(() => service.AskAsync("two", "user:1", TestDb.Today, default));
        Assert.Equal(429, ex.StatusCode);
    }

    [Fact]
    public async Task When_the_ai_is_unavailable_the_question_is_given_back()
    {
        var limiter = Limiter();
        var service = new AskService(new StubAssistant(() => throw new AiUnavailableException("down")), limiter);

        var ex = await Assert.ThrowsAsync<AiUnavailableException>(() => service.AskAsync("revenue?", "user:1", TestDb.Today, default));
        Assert.Equal(503, ex.StatusCode);
        Assert.Equal(3, limiter.Remaining("user:1"));
    }

    [Fact]
    public void Status_reports_mode_limits_and_max_length()
    {
        var s = new AskService(new DemoAssistant(new AnalyticsTools(new TestDb())), Limiter()).Status("user:1");
        Assert.Equal("demo", s.Mode);
        Assert.Equal(3, s.RemainingToday);
        Assert.Equal(3, s.DailyLimit);
        Assert.Equal(300, s.MaxQuestionLength);
    }
}
