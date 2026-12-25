using Pulseboard.Domain.Enums;

namespace Pulseboard.Domain.Entities;

public class Customer
{
    public int Id { get; set; }
    public string Company { get; set; } = string.Empty;
    public string ContactName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Country { get; set; } = string.Empty;
    public Plan Plan { get; set; } = Plan.Starter;
    public CustomerStatus Status { get; set; } = CustomerStatus.Trial;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<Order> Orders { get; set; } = new List<Order>();

    /// <summary>Monthly recurring revenue: only paying (active) customers count.</summary>
    public decimal Mrr => Status == CustomerStatus.Active ? PlanPricing.MonthlyPrice(Plan) : 0m;
}
