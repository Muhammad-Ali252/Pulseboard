using System.Collections;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Query;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Entities;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Tests.Support;

/// <summary>
/// A small, hand-made data set behind <see cref="IAppDbContext"/>. Every expected number in the tests can be
/// worked out by hand from this file. Queries run with LINQ to Objects (no database, no extra packages).
/// </summary>
public sealed class TestDb : IAppDbContext
{
    /// <summary>"Today" for every test, so results never depend on the real clock.</summary>
    public static readonly DateTime Today = new(2026, 12, 25, 0, 0, 0, DateTimeKind.Utc);

    public static DateTime D(int month, int day, int year = 2026) => new(year, month, day, 10, 0, 0, DateTimeKind.Utc);

    public List<User> UserRows { get; } = [];
    public List<Customer> CustomerRows { get; } =
    [
        new() { Id = 1, Company = "Alpha Co", Country = "Pakistan", Plan = Plan.Pro, Status = CustomerStatus.Active, CreatedAt = D(1, 10) },
        new() { Id = 2, Company = "Beta Ltd", Country = "United States", Plan = Plan.Business, Status = CustomerStatus.Active, CreatedAt = D(6, 5) },
        new() { Id = 3, Company = "Gamma Inc", Country = "United States", Plan = Plan.Starter, Status = CustomerStatus.Churned, CreatedAt = D(3, 2) },
        new() { Id = 4, Company = "Delta LLC", Country = "Germany", Plan = Plan.Enterprise, Status = CustomerStatus.Active, CreatedAt = D(11, 20) },
        new() { Id = 5, Company = "Echo Labs", Country = "Pakistan", Plan = Plan.Starter, Status = CustomerStatus.Trial, CreatedAt = D(12, 1) },
    ];

    // Default tool range is 2026-09-27 .. 2026-12-25. In that range, paid revenue = 147 + 387 + 399 + 49 = 982 from 8 paid orders.
    public List<Order> OrderRows { get; } =
    [
        O(1, 1, "Alpha Co", Plan.Pro, 49, OrderStatus.Paid, D(10, 1)),
        O(2, 1, "Alpha Co", Plan.Pro, 49, OrderStatus.Paid, D(11, 1)),
        O(3, 1, "Alpha Co", Plan.Pro, 49, OrderStatus.Paid, D(12, 1)),
        O(4, 2, "Beta Ltd", Plan.Business, 129, OrderStatus.Paid, D(10, 5)),
        O(5, 2, "Beta Ltd", Plan.Business, 129, OrderStatus.Paid, D(11, 5)),
        O(6, 2, "Beta Ltd", Plan.Business, 129, OrderStatus.Paid, D(12, 5)),
        O(7, 2, "Beta Ltd", Plan.Business, 129, OrderStatus.Refunded, D(12, 6)),
        O(8, 4, "Delta LLC", Plan.Enterprise, 399, OrderStatus.Paid, D(12, 20)),
        O(9, 4, "Delta LLC", Plan.Enterprise, 399, OrderStatus.Failed, D(11, 21)),
        O(10, 3, "Gamma Inc", Plan.Starter, 19, OrderStatus.Paid, D(4, 1)),           // outside the default range
        O(11, 5, "Echo Labs", Plan.Starter, 19, OrderStatus.Pending, D(12, 10)),
        O(12, null, "Old Corp", Plan.Pro, 49, OrderStatus.Paid, D(11, 15)),             // customer was deleted
    ];
    public List<ActivityLog> ActivityRows { get; } = [];

    public DbSet<User> Users => new FakeDbSet<User>(UserRows);
    public DbSet<Customer> Customers => new FakeDbSet<Customer>(CustomerRows);
    public DbSet<Order> Orders => new FakeDbSet<Order>(OrderRows);
    public DbSet<ActivityLog> ActivityLogs => new FakeDbSet<ActivityLog>(ActivityRows);

    public int SaveCalls { get; private set; }
    public Task<int> SaveChangesAsync(CancellationToken ct = default) { SaveCalls++; return Task.FromResult(0); }

    private static Order O(int id, int? customerId, string name, Plan plan, decimal amount, OrderStatus status, DateTime at) =>
        new() { Id = id, Number = $"INV-{id}", CustomerId = customerId, CustomerName = name, Plan = plan, Amount = amount, Status = status, CreatedAt = at };
}

/// <summary>A read-only DbSet over a list that supports EF Core's async operators (ToListAsync, CountAsync, ...).</summary>
internal sealed class FakeDbSet<T>(List<T> rows) : DbSet<T>, IQueryable<T>, IAsyncEnumerable<T> where T : class
{
    private readonly TestAsyncEnumerable<T> _query = new(rows);

    public override IEntityType EntityType => throw new NotSupportedException();
    Type IQueryable.ElementType => typeof(T);
    Expression IQueryable.Expression => ((IQueryable)_query).Expression;
    IQueryProvider IQueryable.Provider => ((IQueryable)_query).Provider;
    IEnumerator<T> IEnumerable<T>.GetEnumerator() => rows.GetEnumerator();
    IEnumerator IEnumerable.GetEnumerator() => rows.GetEnumerator();
    IAsyncEnumerator<T> IAsyncEnumerable<T>.GetAsyncEnumerator(CancellationToken ct) => new TestAsyncEnumerator<T>(rows.GetEnumerator());
}

internal sealed class TestAsyncEnumerable<T> : EnumerableQuery<T>, IAsyncEnumerable<T>, IQueryable<T>
{
    public TestAsyncEnumerable(IEnumerable<T> items) : base(items) { }
    public TestAsyncEnumerable(Expression expression) : base(expression) { }

    IQueryProvider IQueryable.Provider => new TestAsyncQueryProvider(this);
    public IAsyncEnumerator<T> GetAsyncEnumerator(CancellationToken ct = default) => new TestAsyncEnumerator<T>(this.AsEnumerable().GetEnumerator());
}

internal sealed class TestAsyncQueryProvider(IQueryProvider inner) : IAsyncQueryProvider
{
    public IQueryable CreateQuery(Expression expression) =>
        (IQueryable)Activator.CreateInstance(typeof(TestAsyncEnumerable<>).MakeGenericType(expression.Type.GetGenericArguments().Last()), expression)!;
    public IQueryable<TElement> CreateQuery<TElement>(Expression expression) => new TestAsyncEnumerable<TElement>(expression);
    public object? Execute(Expression expression) => inner.Execute(expression);
    public TResult Execute<TResult>(Expression expression) => inner.Execute<TResult>(expression);

    public TResult ExecuteAsync<TResult>(Expression expression, CancellationToken ct = default)
    {
        var resultType = typeof(TResult).GetGenericArguments()[0]; // TResult is Task<X>
        var value = typeof(IQueryProvider).GetMethods()
            .Single(m => m.Name == nameof(IQueryProvider.Execute) && m.IsGenericMethod)
            .MakeGenericMethod(resultType).Invoke(this, [expression]);
        return (TResult)typeof(Task).GetMethod(nameof(Task.FromResult))!.MakeGenericMethod(resultType).Invoke(null, [value])!;
    }
}

internal sealed class TestAsyncEnumerator<T>(IEnumerator<T> inner) : IAsyncEnumerator<T>
{
    public T Current => inner.Current;
    public ValueTask<bool> MoveNextAsync() => ValueTask.FromResult(inner.MoveNext());
    public ValueTask DisposeAsync() { inner.Dispose(); return ValueTask.CompletedTask; }
}
