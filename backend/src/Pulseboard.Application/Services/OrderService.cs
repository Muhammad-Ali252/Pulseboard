using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Services;

public class OrderService(IAppDbContext db, ActivityService activity)
{
    public async Task<PagedResult<OrderDto>> ListAsync(ListQuery q, CancellationToken ct)
    {
        var query = db.Orders.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q.Search))
            query = query.Where(o => o.Number.Contains(q.Search) || o.CustomerName.Contains(q.Search));
        if (Enum.TryParse<OrderStatus>(q.Status, true, out var status))
            query = query.Where(o => o.Status == status);

        var page = await query.OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id).ToPagedAsync(q, ct);
        return new PagedResult<OrderDto>(page.Items.Select(o => o.ToDto()).ToList(), page.Total, page.Page, page.PageSize);
    }

    public async Task<OrderDto> UpdateStatusAsync(int id, OrderStatus status, CancellationToken ct)
    {
        if (!Enum.IsDefined(status)) throw new BadRequestException("Invalid status.");
        var order = await db.Orders.FindAsync([id], ct) ?? throw new NotFoundException("Order not found.");
        order.Status = status;
        activity.Log($"marked {order.Number} as", status.ToString());
        await db.SaveChangesAsync(ct);
        return order.ToDto();
    }
}
