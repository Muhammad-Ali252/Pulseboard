using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;

namespace Pulseboard.Application.Ai;

/// <summary>Validates the question, applies the daily limit and asks whichever assistant is configured.</summary>
public class AskService(IAiAssistant assistant, IAiRateLimiter limiter)
{
    public AiStatusDto Status(string limiterKey) =>
        new(assistant.Mode, limiter.Remaining(limiterKey), limiter.DailyLimit, AiLimits.MaxQuestionLength);

    public async Task<AskResponse> AskAsync(string? question, string limiterKey, DateTime today, CancellationToken ct)
    {
        var q = question?.Trim() ?? "";
        if (q.Length == 0) throw new BadRequestException("Please type a question.");
        if (q.Length > AiLimits.MaxQuestionLength) throw new BadRequestException($"Please keep the question under {AiLimits.MaxQuestionLength} characters.");

        if (!limiter.TryConsume(limiterKey))
            throw new AiLimitReachedException("You have used all of today's AI questions. Please try again tomorrow.");

        try
        {
            var a = await assistant.AskAsync(q, today, ct);
            return new AskResponse(a.Answer, a.Chart, a.ToolCalls, assistant.Mode, limiter.Remaining(limiterKey));
        }
        catch (Exception ex) when (ex is AiUnavailableException or OperationCanceledException)
        {
            limiter.Refund(limiterKey); // the user did not get an answer, so the question is not counted
            throw;
        }
    }
}
