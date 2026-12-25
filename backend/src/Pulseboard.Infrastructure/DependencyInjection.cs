using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Pulseboard.Application.Ai;
using Pulseboard.Application.Interfaces;
using Pulseboard.Infrastructure.Ai;
using Pulseboard.Infrastructure.Auth;
using Pulseboard.Infrastructure.Persistence;

namespace Pulseboard.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<AppDbContext>(o => o.UseSqlServer(config.GetConnectionString("Default")));
        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        services.Configure<JwtOptions>(config.GetSection(JwtOptions.Section));
        services.AddSingleton<IJwtTokenService, JwtTokenService>();
        services.AddSingleton<IPasswordHasher, PasswordHasher>();

        // ---- "Ask your data" AI assistant ----
        // Claude is used when Anthropic:ApiKey is set (user-secrets or the Anthropic__ApiKey environment variable);
        // otherwise the free DemoAssistant answers with the same tools.
        services.Configure<AnthropicOptions>(config.GetSection(AnthropicOptions.Section));
        services.Configure<AiOptions>(config.GetSection(AiOptions.Section));
        services.AddSingleton<IAiRateLimiter, DailyLimiter>();
        services.AddScoped<DemoAssistant>();
        services.AddHttpClient<ClaudeAssistant>((sp, c) =>
            c.Timeout = TimeSpan.FromSeconds(Math.Clamp(sp.GetRequiredService<IOptions<AnthropicOptions>>().Value.TimeoutSeconds, 5, 120)));
        services.AddScoped<IAiAssistant>(sp =>
            string.IsNullOrWhiteSpace(sp.GetRequiredService<IOptions<AnthropicOptions>>().Value.ApiKey)
                ? sp.GetRequiredService<DemoAssistant>()
                : sp.GetRequiredService<ClaudeAssistant>());
        return services;
    }
}
