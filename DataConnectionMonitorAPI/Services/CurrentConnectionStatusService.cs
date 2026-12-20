using Microsoft.AspNetCore.SignalR;

namespace DataConnectionMonitorAPI
{
  public class CurrentConnectionStatusService(
    IHubContext<DisconnectionsHub> hubContext,
    ILogger<CurrentConnectionStatusService> logger,
    MonitorStatusReader statusReader) : BackgroundService
  {
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
      // A file watcher cannot tell us that writes have stopped. Poll the local
      // file so an expired heartbeat becomes a status change in its own right.
      using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
      string? previousStatus = null;

      try
      {
        do
        {
          var status = statusReader.ReadStatus();
          if (status != previousStatus)
          {
            logger.LogInformation("Monitor status changed from {PreviousStatus} to {Status}",
              previousStatus ?? "Unknown", status);
            await hubContext.Clients.All.SendAsync("CurrentConnectionStatus", status, stoppingToken);
            previousStatus = status;
          }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
      }
      catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
      {
        // Normal service shutdown.
      }
    }
  }
}
