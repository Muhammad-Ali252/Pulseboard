using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Pulseboard.Application.Ai;
using Pulseboard.Infrastructure.Ai;
using Pulseboard.Tests.Support;

namespace Pulseboard.Tests;

/// <summary>The Messages API is replaced by a fake handler, so these tests never call the network or spend money.</summary>
public class ClaudeAssistantTests
{
    private sealed class FakeApi(params Func<JsonObject, (HttpStatusCode, string)>[] replies) : HttpMessageHandler
    {
        public List<JsonObject> Requests { get; } = [];
        public List<HttpRequestMessage> Raw { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var body = (JsonObject)JsonNode.Parse(await request.Content!.ReadAsStringAsync(ct))!;
            Requests.Add(body);
            Raw.Add(request);
            var (status, json) = replies[Math.Min(Requests.Count - 1, replies.Length - 1)](body);
            return new HttpResponseMessage(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
        }
    }

    private static ClaudeAssistant Create(FakeApi api, string key = "test-key") =>
        new(new HttpClient(api), new AnalyticsTools(new TestDb()),
            Options.Create(new AnthropicOptions { ApiKey = key, Model = "claude-sonnet-5-5" }), NullLogger<ClaudeAssistant>.Instance);

    private static string ToolUse(string id, string name, string inputJson) =>
        $$"""{"stop_reason":"tool_use","content":[{"type":"tool_use","id":"{{id}}","name":"{{name}}","input":{{inputJson}}}]}""";

    private static string Text(string text) =>
        $$"""{"stop_reason":"end_turn","content":[{"type":"text","text":"{{text}}"}]}""";

    [Fact]
    public async Task Runs_the_tool_the_model_asks_for_and_returns_the_final_text()
    {
        var api = new FakeApi(
            _ => (HttpStatusCode.OK, ToolUse("t1", AnalyticsTools.Revenue, """{"group_by":"plan"}""")),
            _ => (HttpStatusCode.OK, Text("Enterprise earned the most: $399 from 2026-09-27 to 2026-12-25.")));

        var a = await Create(api).AskAsync("Which plan earns the most?", TestDb.Today);

        Assert.Equal("Enterprise earned the most: $399 from 2026-09-27 to 2026-12-25.", a.Answer);
        Assert.Equal(AnalyticsTools.Revenue, Assert.Single(a.ToolCalls).Name);
        Assert.Equal("Enterprise", a.Chart!.Labels[0]);

        // Second request carries the real tool result back to the model.
        var toolResult = api.Requests[1]["messages"]!.AsArray().Last()!["content"]!.AsArray()[0]!;
        Assert.Equal("tool_result", toolResult["type"]!.GetValue<string>());
        Assert.Equal("t1", toolResult["tool_use_id"]!.GetValue<string>());
        Assert.Contains("\"totalRevenue\":982", toolResult["content"]!.GetValue<string>());
    }

    [Fact]
    public async Task Sends_the_key_version_model_and_the_four_tools()
    {
        var api = new FakeApi(_ => (HttpStatusCode.OK, Text("Hi")));
        await Create(api).AskAsync("hello", TestDb.Today);

        var req = Assert.Single(api.Raw);
        Assert.Equal(ClaudeAssistant.Endpoint, req.RequestUri!.ToString());
        Assert.Equal("test-key", req.Headers.GetValues("x-api-key").Single());
        Assert.Equal("2023-06-01", req.Headers.GetValues("anthropic-version").Single());
        Assert.Equal("claude-sonnet-5-5", api.Requests[0]["model"]!.GetValue<string>());
        Assert.Equal(4, api.Requests[0]["tools"]!.AsArray().Count);
        Assert.Contains("never invent", api.Requests[0]["system"]!.GetValue<string>(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task An_unknown_tool_from_the_model_becomes_an_error_result_not_a_crash()
    {
        var api = new FakeApi(
            _ => (HttpStatusCode.OK, ToolUse("t1", "drop_tables", "{}")),
            _ => (HttpStatusCode.OK, Text("I can only answer questions about revenue, customers and orders.")));

        var a = await Create(api).AskAsync("delete everything", TestDb.Today);

        var toolResult = api.Requests[1]["messages"]!.AsArray().Last()!["content"]!.AsArray()[0]!;
        Assert.True(toolResult["is_error"]!.GetValue<bool>());
        Assert.Empty(a.ToolCalls);
    }

    [Fact]
    public async Task Stops_after_five_steps()
    {
        var api = new FakeApi(_ => (HttpStatusCode.OK, ToolUse("t", AnalyticsTools.Revenue, "{}")));
        var a = await Create(api).AskAsync("loop forever", TestDb.Today);

        Assert.Equal(ClaudeAssistant.MaxSteps, api.Requests.Count);
        Assert.Contains("too many steps", a.Answer);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError)]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task Provider_errors_become_a_clean_503(HttpStatusCode status)
    {
        var api = new FakeApi(_ => (status, """{"type":"error","error":{"message":"secret details"}}"""));
        var ex = await Assert.ThrowsAsync<AiUnavailableException>(() => Create(api).AskAsync("revenue?", TestDb.Today));

        Assert.Equal(503, ex.StatusCode);
        Assert.DoesNotContain("secret details", ex.Message);
    }

    [Fact]
    public async Task Without_a_key_it_refuses_to_call_the_api()
    {
        var api = new FakeApi(_ => (HttpStatusCode.OK, Text("never")));
        await Assert.ThrowsAsync<AiUnavailableException>(() => Create(api, key: "").AskAsync("revenue?", TestDb.Today));
        Assert.Empty(api.Requests);
    }
}
