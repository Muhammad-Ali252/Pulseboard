using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain;
using Pulseboard.Domain.Entities;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Infrastructure.Persistence;

/// <summary>Fills an empty database with realistic sample data (the same story the live demo shows).</summary>
public static class DbSeeder
{
    private static readonly string[] Companies =
    [
        "Northwind Labs", "Brightpath Media", "Cobalt Logistics", "Fernhill Dental", "Harbor & Co", "Ironleaf Studio",
        "Juniper Health", "Kestrel Analytics", "Lumen Retail", "Maple Freight", "Nimbus Cloud", "Oakridge Realty",
        "Pinecrest Legal", "Quartz Fintech", "Redwood Foods", "Sablewave Audio", "Tidal Fitness", "Umbra Security",
        "Vantage Motors", "Willow Education", "Xenon Robotics", "Yarrow Pharma", "Zephyr Travel", "Alder Insurance",
        "Bluebird Events", "Crescent Bakery", "Driftwood Hotels", "Ember Coffee", "Falcon Courier", "Granite Build",
        "Hazel Clinics", "Indigo Print", "Jade Interiors", "Keystone HR", "Lark Marketing", "Meridian Energy",
        "Nova Pets", "Orchid Spa", "Prism Optics", "Quill Publishing", "Riverstone Farms", "Summit Outdoors",
    ];
    private static readonly string[] First = ["Sarah", "James", "Ayesha", "Daniel", "Maria", "Omar", "Emily", "Lucas", "Fatima", "Noah", "Sofia", "Hina"];
    private static readonly string[] Last = ["Khan", "Smith", "Garcia", "Ahmed", "Brown", "Rossi", "Miller", "Malik", "Wilson", "Silva"];
    private static readonly string[] Countries = ["United States", "United Kingdom", "Canada", "Germany", "Australia", "UAE", "Pakistan", "Netherlands"];

    public static async Task SeedAsync(AppDbContext db, IPasswordHasher hasher, CancellationToken ct = default)
    {
        if (!await db.Users.AnyAsync(ct)) await SeedBaseAsync(db, hasher, ct);
        await TopUpAsync(db, hasher, ct);
    }

    private static async Task SeedBaseAsync(AppDbContext db, IPasswordHasher hasher, CancellationToken ct)
    {

        var rnd = new Random(42);
        T Pick<T>(IReadOnlyList<T> list) => list[rnd.Next(list.Count)];
        var now = DateTime.UtcNow;
        DateTime DaysAgo(double days) => now.AddDays(-days).AddMinutes(-rnd.Next(0, 1440));

        db.Users.AddRange(
            new User { Name = "Admin User", Email = "admin@pulseboard.dev", Role = Role.Admin, PasswordHash = hasher.Hash("Admin@123"), CreatedAt = DaysAgo(400) },
            new User { Name = "Mia Manager", Email = "manager@pulseboard.dev", Role = Role.Manager, PasswordHash = hasher.Hash("Manager@123"), CreatedAt = DaysAgo(300) },
            new User { Name = "Victor Viewer", Email = "viewer@pulseboard.dev", Role = Role.Viewer, PasswordHash = hasher.Hash("Viewer@123"), CreatedAt = DaysAgo(200) });
        await db.SaveChangesAsync(ct); // admin gets Id 1 on an empty database

        Plan[] planMix = [Plan.Starter, Plan.Starter, Plan.Pro, Plan.Pro, Plan.Pro, Plan.Business, Plan.Business, Plan.Enterprise];
        var customers = Companies.Select(company =>
        {
            var roll = rnd.NextDouble();
            var contact = $"{Pick(First)} {Pick(Last)}";
            return new Customer
            {
                Company = company,
                ContactName = contact,
                Email = $"{contact.Split(' ')[0].ToLower()}@{new string(company.ToLower().Where(char.IsLetter).ToArray())}.com",
                Country = Pick(Countries),
                Plan = Pick(planMix),
                Status = roll < 0.8 ? CustomerStatus.Active : roll < 0.92 ? CustomerStatus.Trial : CustomerStatus.Churned,
                CreatedAt = DaysAgo(360 * Math.Pow(rnd.NextDouble(), 1.5)), // skewed recent: a growing business
            };
        }).ToList();
        db.Customers.AddRange(customers);
        await db.SaveChangesAsync(ct);

        var number = 1000;
        var orders = new List<Order>();
        for (var d = 364; d >= 0; d--)
        {
            var expected = 1 + 2 * ((364 - d) / 364.0); // about 1 order a day a year ago, about 3 now
            var perDay = (int)Math.Floor(expected + rnd.NextDouble() - 0.5 + (rnd.NextDouble() - 0.5));
            for (var k = 0; k < perDay; k++)
            {
                var c = Pick(customers);
                var roll = rnd.NextDouble();
                var plan = rnd.NextDouble() < (365 - d) / 900.0 ? Pick(new[] { Plan.Business, Plan.Enterprise }) : c.Plan;
                orders.Add(new Order
                {
                    Number = $"INV-{++number}",
                    CustomerId = c.Id,
                    CustomerName = c.Company,
                    Plan = plan,
                    Amount = PlanPricing.MonthlyPrice(plan),
                    Status = roll < 0.82 ? OrderStatus.Paid : roll < 0.91 ? OrderStatus.Pending : roll < 0.97 ? OrderStatus.Failed : OrderStatus.Refunded,
                    CreatedAt = DaysAgo(d),
                });
            }
        }
        db.Orders.AddRange(orders);

        string[] actions = ["updated customer", "created customer", "changed plan to Business for"];
        string[] people = ["Admin User", "Mia Manager"];
        db.ActivityLogs.AddRange(Enumerable.Range(0, 12).Select(i => new ActivityLog
        {
            UserName = Pick(people),
            Action = Pick(actions),
            Target = Pick(customers).Company,
            CreatedAt = now.AddHours(-i * 3.3),
        }));

        await db.SaveChangesAsync(ct);
    }

    // ---------------------------------------------------------------------------------------------
    // Top-up: makes the demo feel like a real, busy business. Only ADDS rows, never deletes, and
    // stops once the targets are reached, so it is safe to run on every startup.
    // ---------------------------------------------------------------------------------------------
    private const int TargetCustomers = 200;
    private const int TargetUsers = 10;

    private static readonly string[] NamePrefix =
    [
        "Apex", "Blue", "Bright", "Cedar", "Clear", "Coastal", "Crown", "Delta", "Echo", "Elm", "First", "Golden",
        "Green", "Harbor", "High", "Iron", "Lake", "Lime", "Metro", "North", "Oak", "Orbit", "Peak", "Pixel",
        "Prime", "Rapid", "Silver", "Smart", "Solar", "South", "Star", "Stone", "True", "Urban", "Vista", "West",
    ];
    private static readonly string[] NameSuffix =
    [
        "Analytics", "Bakery", "Builders", "Cafe", "Clinic", "Consulting", "Dental", "Digital", "Events", "Fitness",
        "Foods", "Health", "Labs", "Legal", "Logistics", "Media", "Motors", "Pharmacy", "Realty", "Retail",
        "Salon", "Security", "Software", "Studio", "Supplies", "Tours", "Tutors", "Ventures",
    ];
    private static readonly string[] MoreCountries = ["United States", "United States", "United Kingdom", "Canada", "Germany", "Australia", "UAE", "Pakistan", "Netherlands", "Saudi Arabia", "Ireland", "France", "Sweden", "Singapore"];

    private static async Task TopUpAsync(AppDbContext db, IPasswordHasher hasher, CancellationToken ct)
    {
        var rnd = new Random(2027);
        T Pick<T>(IReadOnlyList<T> list) => list[rnd.Next(list.Count)];
        var now = DateTime.UtcNow;
        DateTime DaysAgo(double days) => now.AddDays(-days).AddMinutes(-rnd.Next(0, 1440));

        // ---- Team members ----
        var userCount = await db.Users.CountAsync(ct);
        if (userCount < TargetUsers)
        {
            var emails = (await db.Users.Select(u => u.Email).ToListAsync(ct)).ToHashSet();
            var hash = hasher.Hash("Welcome@123");
            for (var i = 0; userCount < TargetUsers && i < 100; i++)
            {
                var name = $"{Pick(First)} {Pick(Last)}";
                var email = $"{name.ToLower().Replace(' ', '.')}@pulseboard.dev";
                if (!emails.Add(email)) continue;
                db.Users.Add(new User
                {
                    Name = name, Email = email, PasswordHash = hash,
                    Role = rnd.NextDouble() < 0.4 ? Role.Manager : Role.Viewer,
                    IsActive = rnd.NextDouble() > 0.1,
                    LastLoginAt = rnd.NextDouble() > 0.2 ? DaysAgo(rnd.Next(0, 30)) : null,
                    CreatedAt = DaysAgo(rnd.Next(30, 360)),
                });
                userCount++;
            }
            await db.SaveChangesAsync(ct);
        }

        // ---- Customers ----
        var customerCount = await db.Customers.CountAsync(ct);
        if (customerCount >= TargetCustomers) return;

        var names = (await db.Customers.Select(c => c.Company).ToListAsync(ct)).ToHashSet();
        Plan[] planMix = [Plan.Starter, Plan.Starter, Plan.Starter, Plan.Pro, Plan.Pro, Plan.Pro, Plan.Business, Plan.Business, Plan.Enterprise];
        var added = new List<Customer>();
        for (var i = 0; customerCount + added.Count < TargetCustomers && i < 5000; i++)
        {
            var company = $"{Pick(NamePrefix)} {Pick(NameSuffix)}";
            if (!names.Add(company)) continue;
            var contact = $"{Pick(First)} {Pick(Last)}";
            var roll = rnd.NextDouble();
            added.Add(new Customer
            {
                Company = company,
                ContactName = contact,
                Email = $"{contact.Split(' ')[0].ToLower()}@{new string(company.ToLower().Where(char.IsLetter).ToArray())}.com",
                Country = Pick(MoreCountries),
                Plan = Pick(planMix),
                Status = roll < 0.78 ? CustomerStatus.Active : roll < 0.9 ? CustomerStatus.Trial : CustomerStatus.Churned,
                CreatedAt = DaysAgo(360 * Math.Pow(rnd.NextDouble(), 1.4)),
            });
        }
        db.Customers.AddRange(added);
        await db.SaveChangesAsync(ct);

        // ---- Orders for the new customers (each one billed monthly since it joined) ----
        var lastNumber = (await db.Orders.Select(o => o.Number).ToListAsync(ct))
            .Select(n => int.TryParse(n.Replace("INV-", ""), out var x) ? x : 0)
            .DefaultIfEmpty(1000).Max();

        var orders = new List<Order>();
        foreach (var c in added)
        {
            var end = c.Status == CustomerStatus.Churned ? c.CreatedAt.AddDays(rnd.Next(40, 200)) : now;
            for (var at = c.CreatedAt.AddDays(c.Status == CustomerStatus.Trial ? 14 : 0); at <= end && at <= now; at = at.AddMonths(1))
            {
                // some customers upgrade over time
                var plan = c.Plan;
                if (plan != Plan.Enterprise && rnd.NextDouble() < 0.04) plan = plan + 1;
                var roll = rnd.NextDouble();
                orders.Add(new Order
                {
                    CustomerId = c.Id,
                    CustomerName = c.Company,
                    Plan = plan,
                    Amount = PlanPricing.MonthlyPrice(plan),
                    Status = roll < 0.86 ? OrderStatus.Paid : roll < 0.93 ? OrderStatus.Pending : roll < 0.98 ? OrderStatus.Failed : OrderStatus.Refunded,
                    CreatedAt = at.AddMinutes(rnd.Next(0, 600)),
                });
            }
        }
        foreach (var o in orders.OrderBy(o => o.CreatedAt)) o.Number = $"INV-{++lastNumber}";
        db.Orders.AddRange(orders);

        // ---- A busier activity feed ----
        var team = await db.Users.Where(u => u.IsActive).Select(u => u.Name).ToListAsync(ct);
        string[] actions = ["updated customer", "created customer", "changed plan to Business for", "added a note on", "exported report for"];
        db.ActivityLogs.AddRange(Enumerable.Range(0, 30).Select(i => new ActivityLog
        {
            UserName = Pick(team),
            Action = Pick(actions),
            Target = Pick(added).Company,
            CreatedAt = now.AddHours(-i * 5.5 - rnd.NextDouble() * 3),
        }));

        await db.SaveChangesAsync(ct);
    }
}
