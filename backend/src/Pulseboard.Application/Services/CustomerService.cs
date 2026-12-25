using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Entities;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Services;

public class CustomerService(IAppDbContext db, ActivityService activity)
{
    public async Task<PagedResult<CustomerDto>> ListAsync(ListQuery q, CancellationToken ct)
    {
        var query = db.Customers.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q.Search))
            query = query.Where(c => c.Company.Contains(q.Search) || c.ContactName.Contains(q.Search) || c.Email.Contains(q.Search));
        if (Enum.TryParse<CustomerStatus>(q.Status, true, out var status))
            query = query.Where(c => c.Status == status);

        var page = await query.OrderByDescending(c => c.CreatedAt).ToPagedAsync(q, ct);
        return new PagedResult<CustomerDto>(page.Items.Select(c => c.ToDto()).ToList(), page.Total, page.Page, page.PageSize);
    }

    public async Task<CustomerDto> GetAsync(int id, CancellationToken ct) =>
        (await db.Customers.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id, ct) ?? throw new NotFoundException("Customer not found.")).ToDto();

    public async Task<CustomerDto> CreateAsync(SaveCustomerRequest r, CancellationToken ct)
    {
        var customer = new Customer();
        Apply(customer, r);
        db.Customers.Add(customer);
        activity.Log("created customer", customer.Company);
        await db.SaveChangesAsync(ct);
        return customer.ToDto();
    }

    public async Task<CustomerDto> UpdateAsync(int id, SaveCustomerRequest r, CancellationToken ct)
    {
        var customer = await db.Customers.FindAsync([id], ct) ?? throw new NotFoundException("Customer not found.");
        Apply(customer, r);
        activity.Log("updated customer", customer.Company);
        await db.SaveChangesAsync(ct);
        return customer.ToDto();
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var customer = await db.Customers.FindAsync([id], ct) ?? throw new NotFoundException("Customer not found.");
        db.Customers.Remove(customer); // orders keep their CustomerName snapshot (FK set to null)
        activity.Log("deleted customer", customer.Company);
        await db.SaveChangesAsync(ct);
    }

    private static void Apply(Customer c, SaveCustomerRequest r)
    {
        c.Company = r.Company.Trim();
        c.ContactName = r.ContactName.Trim();
        c.Email = r.Email.Trim().ToLower();
        c.Country = r.Country.Trim();
        c.Plan = r.Plan;
        c.Status = r.Status;
    }
}
