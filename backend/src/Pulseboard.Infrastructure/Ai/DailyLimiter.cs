using Microsoft.Extensions.Options;
using Pulseboard.Application.Ai;

namespace Pulseboard.Infrastructure.Ai;

/// <summary>
/// Caps AI questions per user (or IP) per day and in total per day. In memory on purpose:
/// it resets when the API restarts, which is fine for a demo. Counts roll over at midnight UTC.
/// </summary>
public class DailyLimiter : IAiRateLimiter
{
    private readonly Dictionary<string, int> _perKey = new(StringComparer.Ordinal);
    private readonly int _perKeyLimit;
    private readonly int _globalLimit;
    private readonly Func<DateTime> _today;
    private readonly object _gate = new();
    private DateTime _day;
    private int _global;

    public DailyLimiter(IOptions<AiOptions> options) : this(options.Value.DailyLimitPerUser, options.Value.DailyLimitGlobal, () => DateTime.UtcNow.Date) { }

    public DailyLimiter(int perKeyLimit, int globalLimit, Func<DateTime> today)
    {
        _perKeyLimit = Math.Max(0, perKeyLimit);
        _globalLimit = Math.Max(0, globalLimit);
        _today = today;
        _day = today().Date;
    }

    public int DailyLimit => _perKeyLimit;

    public bool TryConsume(string key)
    {
        lock (_gate)
        {
            RollOver();
            var used = _perKey.GetValueOrDefault(key);
            if (used >= _perKeyLimit || _global >= _globalLimit) return false;
            _perKey[key] = used + 1;
            _global++;
            return true;
        }
    }

    public void Refund(string key)
    {
        lock (_gate)
        {
            RollOver();
            if (_perKey.TryGetValue(key, out var used) && used > 0)
            {
                _perKey[key] = used - 1;
                _global = Math.Max(0, _global - 1);
            }
        }
    }

    public int Remaining(string key)
    {
        lock (_gate)
        {
            RollOver();
            return Math.Max(0, Math.Min(_perKeyLimit - _perKey.GetValueOrDefault(key), _globalLimit - _global));
        }
    }

    private void RollOver()
    {
        var today = _today().Date;
        if (today == _day) return;
        _day = today;
        _perKey.Clear();
        _global = 0;
    }
}
