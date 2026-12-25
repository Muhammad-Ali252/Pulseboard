using Microsoft.EntityFrameworkCore;
using Pulseboard.Application.Dtos;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Entities;

namespace Pulseboard.Application.Services;

public class ActivityService(IAppDbContext db, ICurrentUser currentUser)
{
    /// <summary>Adds an audit entry. It is saved together with the caller's next SaveChangesAsync.</summary>
    public void Log(string action, string target) =>
        db.ActivityLogs.Add(new ActivityLog { UserName = currentUser.Name, Action = action, Target = target, CreatedAt = DateTime.UtcNow });

    public async Task<IReadOnlyList<ActivityDto>> RecentAsync(int count, CancellationToken ct) =>
        (await db.ActivityLogs.AsNoTracking().OrderByDescending(a => a.CreatedAt).Take(count).ToListAsync(ct))
            .Select(a => a.ToDto()).ToList();
}
