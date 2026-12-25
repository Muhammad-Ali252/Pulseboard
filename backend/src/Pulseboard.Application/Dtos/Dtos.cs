using System.ComponentModel.DataAnnotations;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Dtos;

// ---- Auth ----
public record LoginRequest([Required, EmailAddress] string Email, [Required] string Password);
public record AuthUserDto(int Id, string Name, string Email, Role Role);
public record LoginResponse(string Token, DateTime ExpiresAt, AuthUserDto User);

// ---- Users ----
public record UserDto(int Id, string Name, string Email, Role Role, bool IsActive, DateTime? LastLoginAt, DateTime CreatedAt);
public record CreateUserRequest([Required, MaxLength(100)] string Name, [Required, EmailAddress, MaxLength(200)] string Email, Role Role);
public record UpdateUserRequest([Required, MaxLength(100)] string Name, Role Role, bool IsActive);

// ---- Customers ----
public record CustomerDto(int Id, string Company, string ContactName, string Email, string Country, Plan Plan, CustomerStatus Status, decimal Mrr, DateTime CreatedAt);
public record SaveCustomerRequest(
    [Required, MaxLength(150)] string Company,
    [Required, MaxLength(100)] string ContactName,
    [Required, EmailAddress, MaxLength(200)] string Email,
    [Required, MaxLength(80)] string Country,
    Plan Plan,
    CustomerStatus Status);

// ---- Orders ----
public record OrderDto(int Id, string Number, int? CustomerId, string CustomerName, Plan Plan, decimal Amount, OrderStatus Status, DateTime CreatedAt);
public record UpdateOrderStatusRequest(OrderStatus Status);

// ---- Dashboard & reports ----
public record KpiDto(decimal Value, decimal Change);
public record MonthRevenueDto(string Month, decimal Revenue);
public record PlanCountDto(Plan Plan, int Count);
public record ActivityDto(int Id, string UserName, string Action, string Target, DateTime CreatedAt);
public record DashboardSummaryDto(
    KpiDto Revenue,
    KpiDto ActiveSubscriptions,
    KpiDto NewCustomers,
    KpiDto ChurnRate,
    IReadOnlyList<MonthRevenueDto> RevenueByMonth,
    IReadOnlyList<PlanCountDto> PlanBreakdown,
    IReadOnlyList<OrderDto> RecentOrders,
    IReadOnlyList<ActivityDto> RecentActivity);
public record MonthlyReportRowDto(string Month, decimal Revenue, int Orders, int NewCustomers, decimal Refunds);
