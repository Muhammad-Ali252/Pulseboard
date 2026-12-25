using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;

namespace Pulseboard.Application.Ai;

/// <summary>Answers a business question from our data. Implemented by ClaudeAssistant and DemoAssistant (Infrastructure).</summary>
public interface IAiAssistant
{
    /// <summary>"claude" or "demo".</summary>
    string Mode { get; }

    Task<AiAnswer> AskAsync(string question, DateTime today, CancellationToken ct = default);
}

/// <summary>Counts AI questions per user (or IP) per day and in total per day.</summary>
public interface IAiRateLimiter
{
    int DailyLimit { get; }
    bool TryConsume(string key);
    /// <summary>Gives a question back when the AI service failed, so the user is not charged for it.</summary>
    void Refund(string key);
    int Remaining(string key);
}

/// <summary>The AI service could not answer (no connection, timeout, error from the provider). Sent as 503.</summary>
public sealed class AiUnavailableException(string message) : AppException(message, 503);

/// <summary>The daily question limit is used up. Sent as 429.</summary>
public sealed class AiLimitReachedException(string message) : AppException(message, 429);
