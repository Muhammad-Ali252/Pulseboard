using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Entities;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Services;

public class DashboardService(IAppDbContext db, ActivityService activity)
{
    public async Task<DashboardSummaryDto> SummaryAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var d30 = now.AddDays(-30);
        var d60 = now.AddDays(-60);
        var months = LastMonths(12);

        var customers = await db.Customers.AsNoTracking().ToListAsync(ct);
        var paid = await db.Orders.AsNoTracking()
            .Where(o => o.Status == OrderStatus.Paid && o.CreatedAt >= months[0])
            .Select(o => new { o.Amount, o.CreatedAt })
            .ToListAsync(ct);

        decimal Revenue(DateTime from, DateTime to) => paid.Where(o => o.CreatedAt >= from && o.CreatedAt < to).Sum(o => o.Amount);
        int NewCustomers(DateTime from, DateTime to) => customers.Count(c => c.CreatedAt >= from && c.CreatedAt < to);
        static decimal Churn(IReadOnlyCollection<Customer> list) =>
            list.Count == 0 ? 0 : 100m * list.Count(c => c.Status == CustomerStatus.Churned) / list.Count;

        var active = customers.Where(c => c.Status == CustomerStatus.Active).ToList();
        var activePrev = active.Count(c => c.CreatedAt < d30);
        var churnNow = Churn(customers);
        var churnPrev = Churn(customers.Where(c => c.CreatedAt < d30).ToList());
        var revNow = Revenue(d30, now.AddSeconds(1));
        var newNow = NewCustomers(d30, now.AddSeconds(1));

        var recentOrders = await db.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt).Take(6).ToListAsync(ct);

        return new DashboardSummaryDto(
            Revenue: new KpiDto(revNow, PercentChange(revNow, Revenue(d60, d30))),
            ActiveSubscriptions: new KpiDto(active.Count, PercentChange(active.Count, activePrev)),
            NewCustomers: new KpiDto(newNow, PercentChange(newNow, NewCustomers(d60, d30))),
            ChurnRate: new KpiDto(Math.Round(churnNow, 1), Math.Round(churnNow - churnPrev, 1)),
            RevenueByMonth: months.Select(m => new MonthRevenueDto(Label(m), paid.Where(o => SameMonth(o.CreatedAt, m)).Sum(o => o.Amount))).ToList(),
            PlanBreakdown: Enum.GetValues<Plan>().Select(p => new PlanCountDto(p, active.Count(c => c.Plan == p))).ToList(),
            RecentOrders: recentOrders.Select(o => o.ToDto()).ToList(),
            RecentActivity: await activity.RecentAsync(6, ct));
    }

    public async Task<IReadOnlyList<MonthlyReportRowDto>> MonthlyReportAsync(CancellationToken ct)
    {
        var months = LastMonths(12);
        var orders = await db.Orders.AsNoTracking().Where(o => o.CreatedAt >= months[0]).ToListAsync(ct);
        var customers = await db.Customers.AsNoTracking().Where(c => c.CreatedAt >= months[0]).Select(c => c.CreatedAt).ToListAsync(ct);

        return months.Select(m =>
        {
            var inMonth = orders.Where(o => SameMonth(o.CreatedAt, m)).ToList();
            return new MonthlyReportRowDto(
                Label(m),
                inMonth.Where(o => o.Status == OrderStatus.Paid).Sum(o => o.Amount),
                inMonth.Count,
                customers.Count(c => SameMonth(c, m)),
                inMonth.Where(o => o.Status == OrderStatus.Refunded).Sum(o => o.Amount));
        }).ToList();
    }

    private static List<DateTime> LastMonths(int count)
    {
        var first = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        return Enumerable.Range(0, count).Select(i => first.AddMonths(i - (count - 1))).ToList();
    }

    private static bool SameMonth(DateTime d, DateTime month) => d.Year == month.Year && d.Month == month.Month;
    private static string Label(DateTime m) => m.ToString("MMM yy", CultureInfo.InvariantCulture);
    private static decimal PercentChange(decimal now, decimal previous) =>
        previous == 0 ? 0 : Math.Round((now - previous) / previous * 100, 1);
}
