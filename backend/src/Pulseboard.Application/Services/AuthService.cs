using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;

namespace Pulseboard.Application.Services;

public class AuthService(IAppDbContext db, IPasswordHasher hasher, IJwtTokenService tokens)
{
    public async Task<LoginResponse> LoginAsync(LoginRequest request, CancellationToken ct)
    {
        var email = request.Email.Trim().ToLower();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email, ct);

        // Same message for unknown email and wrong password, so accounts can't be discovered.
        if (user is null || !hasher.Verify(user.PasswordHash, request.Password))
            throw new UnauthorizedException("Invalid email or password.");
        if (!user.IsActive)
            throw new ForbiddenException("This account is disabled.");

        user.LastLoginAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        var (token, expiresAt) = tokens.CreateToken(user);
        return new LoginResponse(token, expiresAt, new AuthUserDto(user.Id, user.Name, user.Email, user.Role));
    }
}
