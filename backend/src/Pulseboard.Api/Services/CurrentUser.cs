using System.Security.Claims;
using Pulseboard.Application.Interfaces;
using Pulseboard.Domain.Enums;

namespace Pulseboard.Api.Services;

public class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    public int? Id => int.TryParse(Principal?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Principal?.FindFirstValue("sub"), out var id) ? id : null;
    public string Name => Principal?.FindFirstValue(ClaimTypes.Name) ?? "System";
    public Role? Role => Enum.TryParse<Role>(Principal?.FindFirstValue(ClaimTypes.Role), out var r) ? r : null;
}
