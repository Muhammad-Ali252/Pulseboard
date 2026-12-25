using Microsoft.AspNetCore.Identity;
using Pulseboard.Domain.Entities;

namespace Pulseboard.Infrastructure.Auth;

/// <summary>PBKDF2 hashing via ASP.NET Core Identity's hasher (salted, versioned, upgradeable).</summary>
public class PasswordHasher : Pulseboard.Application.Interfaces.IPasswordHasher
{
    private readonly PasswordHasher<User> _inner = new();

    public string Hash(string password) => _inner.HashPassword(null!, password);

    public bool Verify(string hash, string password) =>
        _inner.VerifyHashedPassword(null!, hash, password) != PasswordVerificationResult.Failed;
}
