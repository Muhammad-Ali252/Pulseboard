using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pulseboard.Application.Ai;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;

namespace Pulseboard.Api.Controllers;

/// <summary>"Ask your data": questions about revenue, customers, orders and churn, answered from our own data.</summary>
[ApiController]
[Authorize]
[Route("api")]
public class AiController(AskService ask, ICurrentUser currentUser) : ControllerBase
{
    /// <summary>Which mode is active (claude or demo) and how many questions are left today.</summary>
    [HttpGet("ai/status")]
    public AiStatusDto Status() => ask.Status(LimiterKey());

    /// <summary>Asks a question (max 300 characters). 429 when the daily limit is used up, 503 when the AI service is unavailable.</summary>
    [HttpPost("ask")]
    public Task<AskResponse> Ask(AskRequest request, CancellationToken ct) =>
        ask.AskAsync(request.Question, LimiterKey(), DateTime.UtcNow.Date, ct);

    /// <summary>Limits are counted per signed-in user, or per IP address as a fallback.</summary>
    private string LimiterKey() =>
        currentUser.Id is int id
            ? $"user:{id}"
            : $"ip:{Request.Headers["CF-Connecting-IP"].FirstOrDefault() ?? HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
}
