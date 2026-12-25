using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Services;

namespace Pulseboard.Api.Controllers;

public static class Roles
{
    public const string Admin = "Admin";
    public const string AdminOrManager = "Admin,Manager";
}

[ApiController]
[Route("api/auth")]
public class AuthController(AuthService auth) : ControllerBase
{
    /// <summary>Signs in and returns a JWT.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    public Task<LoginResponse> Login(LoginRequest request, CancellationToken ct) => auth.LoginAsync(request, ct);
}

[ApiController]
[Authorize]
[Route("api")]
public class DashboardController(DashboardService dashboard, ActivityService activity) : ControllerBase
{
    /// <summary>KPIs, charts and recent records for the dashboard home.</summary>
    [HttpGet("dashboard/summary")]
    public Task<DashboardSummaryDto> Summary(CancellationToken ct) => dashboard.SummaryAsync(ct);

    /// <summary>Revenue, orders, new customers and refunds for each of the last 12 months.</summary>
    [HttpGet("reports/monthly")]
    public Task<IReadOnlyList<MonthlyReportRowDto>> Monthly(CancellationToken ct) => dashboard.MonthlyReportAsync(ct);

    /// <summary>Latest audit log entries.</summary>
    [HttpGet("activity")]
    public Task<IReadOnlyList<ActivityDto>> Activity(CancellationToken ct) => activity.RecentAsync(30, ct);
}

[ApiController]
[Authorize]
[Route("api/customers")]
public class CustomersController(CustomerService customers) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<CustomerDto>> List([FromQuery] ListQuery q, CancellationToken ct) => customers.ListAsync(q, ct);

    [HttpGet("{id:int}")]
    public Task<CustomerDto> Get(int id, CancellationToken ct) => customers.GetAsync(id, ct);

    [HttpPost]
    [Authorize(Roles = Roles.AdminOrManager)]
    public async Task<ActionResult<CustomerDto>> Create(SaveCustomerRequest request, CancellationToken ct)
    {
        var created = await customers.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = Roles.AdminOrManager)]
    public Task<CustomerDto> Update(int id, SaveCustomerRequest request, CancellationToken ct) => customers.UpdateAsync(id, request, ct);

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await customers.DeleteAsync(id, ct);
        return NoContent();
    }
}

[ApiController]
[Authorize]
[Route("api/orders")]
public class OrdersController(OrderService orders) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<OrderDto>> List([FromQuery] ListQuery q, CancellationToken ct) => orders.ListAsync(q, ct);

    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = Roles.AdminOrManager)]
    public Task<OrderDto> UpdateStatus(int id, UpdateOrderStatusRequest request, CancellationToken ct) => orders.UpdateStatusAsync(id, request.Status, ct);
}

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/users")]
public class UsersController(UserService users) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<UserDto>> List([FromQuery] ListQuery q, CancellationToken ct) => users.ListAsync(q, ct);

    /// <summary>Adds a team member with the temporary password from <c>UserService.DefaultPassword</c>.</summary>
    [HttpPost]
    public Task<UserDto> Create(CreateUserRequest request, CancellationToken ct) => users.CreateAsync(request, ct);

    [HttpPut("{id:int}")]
    public Task<UserDto> Update(int id, UpdateUserRequest request, CancellationToken ct) => users.UpdateAsync(id, request, ct);

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await users.DeleteAsync(id, ct);
        return NoContent();
    }
}
