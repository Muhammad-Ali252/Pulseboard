using System.ComponentModel.DataAnnotations;

namespace Pulseboard.Application.Dtos;

// ---- "Ask your data" AI assistant ----

/// <summary>A small chart the UI can draw next to an answer. Unit is "usd" or "count".</summary>
public record ChartSpecDto(string Type, string Title, IReadOnlyList<string> Labels, IReadOnlyList<decimal> Values, string Unit);

/// <summary>One analytics tool that ran to answer a question, shown in the UI as "Looked at: ...".</summary>
public record ToolCallDto(string Name, string Summary);

public record AskRequest([Required, MaxLength(AiLimits.MaxQuestionLength)] string Question);

/// <summary>Mode is "claude" (real model) or "demo" (keyword routing, no API key needed).</summary>
public record AskResponse(string Answer, ChartSpecDto? Chart, IReadOnlyList<ToolCallDto> ToolCalls, string Mode, int RemainingToday);

public record AiStatusDto(string Mode, int RemainingToday, int DailyLimit, int MaxQuestionLength);

/// <summary>What an assistant returns before the API adds the mode and the remaining count.</summary>
public record AiAnswer(string Answer, ChartSpecDto? Chart, IReadOnlyList<ToolCallDto> ToolCalls);

public static class AiLimits
{
    /// <summary>Longest question the API accepts (also sent to the UI through /api/ai/status).</summary>
    public const int MaxQuestionLength = 300;
}
