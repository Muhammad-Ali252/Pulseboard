namespace Pulseboard.Infrastructure.Ai;

/// <summary>
/// "Anthropic" section. The API key is read ONLY from user-secrets or an environment variable
/// (Anthropic__ApiKey), never from appsettings.json, and it is never logged.
/// </summary>
public class AnthropicOptions
{
    public const string Section = "Anthropic";
    public string ApiKey { get; set; } = string.Empty;
    public string Model { get; set; } = "claude-sonnet-5-5";
    public int MaxTokens { get; set; } = 1024;
    public int TimeoutSeconds { get; set; } = 60;
}

/// <summary>"Ai" section: daily limits so a public demo can never run up a big bill.</summary>
public class AiOptions
{
    public const string Section = "Ai";
    public int DailyLimitPerUser { get; set; } = 20;
    public int DailyLimitGlobal { get; set; } = 300;
}
