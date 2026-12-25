using Pulseboard.Domain.Enums;

namespace Pulseboard.Domain.Entities;

public class Order
{
    public int Id { get; set; }
    public string Number { get; set; } = string.Empty;

    /// <summary>Null once the customer is deleted; the invoice itself is kept for the books.</summary>
    public int? CustomerId { get; set; }
    public Customer? Customer { get; set; }

    /// <summary>Snapshot of the company name at the time of the invoice.</summary>
    public string CustomerName { get; set; } = string.Empty;
    public Plan Plan { get; set; }
    public decimal Amount { get; set; }
    public OrderStatus Status { get; set; } = OrderStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
