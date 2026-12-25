using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Common;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Entities;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Application.Services;

public class UserService(IAppDbContext db, IPasswordHasher hasher, ActivityService activity)
{
    /// <summary>Temporary password for invited members until an email invite flow is added.</summary>
    public const string DefaultPassword = "Welcome@123";

    public async Task<PagedResult<UserDto>> ListAsync(ListQuery q, CancellationToken ct)
    {
        var query = db.Users.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q.Search))
            query = query.Where(u => u.Name.Contains(q.Search) || u.Email.Contains(q.Search));

        var page = await query.OrderBy(u => u.Id).ToPagedAsync(q, ct);
        return new PagedResult<UserDto>(page.Items.Select(u => u.ToDto()).ToList(), page.Total, page.Page, page.PageSize);
    }

    public async Task<UserDto> CreateAsync(CreateUserRequest r, CancellationToken ct)
    {
        var email = r.Email.Trim().ToLower();
        if (await db.Users.AnyAsync(u => u.Email.ToLower() == email, ct))
            throw new ConflictException("A user with this email already exists.");

        var user = new User { Name = r.Name.Trim(), Email = email, Role = r.Role, PasswordHash = hasher.Hash(DefaultPassword) };
        db.Users.Add(user);
        activity.Log("invited user", user.Name);
        await db.SaveChangesAsync(ct);
        return user.ToDto();
    }

    public async Task<UserDto> UpdateAsync(int id, UpdateUserRequest r, CancellationToken ct)
    {
        var user = await db.Users.FindAsync([id], ct) ?? throw new NotFoundException("User not found.");
        if (user.IsOwner && (r.Role != Role.Admin || !r.IsActive))
            throw new BadRequestException("The main admin account cannot be demoted or disabled.");

        user.Name = r.Name.Trim();
        user.Role = r.Role;
        user.IsActive = r.IsActive;
        activity.Log("updated user", user.Name);
        await db.SaveChangesAsync(ct);
        return user.ToDto();
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var user = await db.Users.FindAsync([id], ct) ?? throw new NotFoundException("User not found.");
        if (user.IsOwner) throw new BadRequestException("The main admin account cannot be deleted.");

        db.Users.Remove(user);
        activity.Log("removed user", user.Name);
        await db.SaveChangesAsync(ct);
    }
}
