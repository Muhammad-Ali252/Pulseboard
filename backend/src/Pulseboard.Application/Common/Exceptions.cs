namespace Pulseboard.Application.Common;

/// <summary>Base for errors that should reach the client with a clear message and status code.</summary>
public abstract class AppException(string message, int statusCode) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public sealed class NotFoundException(string message) : AppException(message, 404);
public sealed class BadRequestException(string message) : AppException(message, 400);
public sealed class ConflictException(string message) : AppException(message, 409);
public sealed class UnauthorizedException(string message) : AppException(message, 401);
public sealed class ForbiddenException(string message) : AppException(message, 403);
