using Microsoft.Extensions.DependencyInjection;
using Pulseboard.Application.Ai;
using Pulseboard.Application.Services;

namespace Pulseboard.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<ActivityService>();
        services.AddScoped<AuthService>();
        services.AddScoped<UserService>();
        services.AddScoped<CustomerService>();
        services.AddScoped<OrderService>();
        services.AddScoped<DashboardService>();
        services.AddScoped<AnalyticsTools>();
        services.AddScoped<AskService>();
        return services;
    }
}
