using Microsoft.Extensions.Diagnostics.HealthChecks;
using RandomRoom.Api.Data;

namespace RandomRoom.Api.Services;

/// <summary>
/// Reports whether the database answers within a few seconds. Slow or unreachable counts as unhealthy, so an uptime
/// monitor alerts on a database that is down even while the web process itself is fine.
/// </summary>
public sealed class DatabaseHealthCheck(RoomDbContext db) : IHealthCheck
{
    private static readonly TimeSpan Limit = TimeSpan.FromSeconds(5);

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(Limit);
        try
        {
            return await db.Database.CanConnectAsync(limit.Token)
                ? HealthCheckResult.Healthy()
                : HealthCheckResult.Unhealthy("The database did not accept a connection.");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return HealthCheckResult.Unhealthy($"The database did not answer within {Limit.TotalSeconds:0} seconds.");
        }
    }
}
