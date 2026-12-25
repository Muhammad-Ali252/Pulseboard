using Microsoft.EntityFrameworkCore;
using Pulseboard.Domain.Entities;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Interfaces;

/// <summary>The database as the Application layer sees it. Implemented by EF Core in Infrastructure.</summary>
public interface IAppDbContext
{
    DbSet<User> Users { get; }
    DbSet<Customer> Customers { get; }
    DbSet<Order> Orders { get; }
    DbSet<ActivityLog> ActivityLogs { get; }
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string hash, string password);
}

public interface IJwtTokenService
{
    (string Token, DateTime ExpiresAt) CreateToken(User user);
}

/// <summary>The signed-in user for the current request.</summary>
public interface ICurrentUser
{
    int? Id { get; }
    string Name { get; }
    Role? Role { get; }
}
