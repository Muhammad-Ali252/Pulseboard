using Pulseboard.Application.Dtos;
using Pulseboard.Domain.Entities;

namespace Pulseboard.Application.Services;

internal static class Mapping
{
    public static UserDto ToDto(this User u) => new(u.Id, u.Name, u.Email, u.Role, u.IsActive, u.LastLoginAt, u.CreatedAt);
    public static CustomerDto ToDto(this Customer c) => new(c.Id, c.Company, c.ContactName, c.Email, c.Country, c.Plan, c.Status, c.Mrr, c.CreatedAt);
    public static OrderDto ToDto(this Order o) => new(o.Id, o.Number, o.CustomerId, o.CustomerName, o.Plan, o.Amount, o.Status, o.CreatedAt);
    public static ActivityDto ToDto(this ActivityLog a) => new(a.Id, a.UserName, a.Action, a.Target, a.CreatedAt);
}
