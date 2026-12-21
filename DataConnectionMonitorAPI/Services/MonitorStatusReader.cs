using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  // A shared source of truth for both SignalR snapshots and status broadcasts.
  public class MonitorStatusReader
  {
    public const string UnavailableStatus = "MonitorUnavailable";

    private readonly ILogger<MonitorStatusReader> _logger;
    private readonly string _statusFile;
    private readonly TimeSpan _heartbeatTimeout;

    public MonitorStatusReader(ILogger<MonitorStatusReader> logger, IOptions<Config> configuration)
    {
      _logger = logger;
      _statusFile = configuration.Value.CurrentStatusFile ??
        throw new InvalidOperationException("CurrentStatusFile is not configured");
      if (configuration.Value.MonitorHeartbeatTimeoutSeconds <= 0)
      {
        throw new InvalidOperationException("MonitorHeartbeatTimeoutSeconds must be positive");
      }
      _heartbeatTimeout = TimeSpan.FromSeconds(configuration.Value.MonitorHeartbeatTimeoutSeconds);
    }

    public string ReadStatus()
    {
      if (string.IsNullOrWhiteSpace(_statusFile)) return UnavailableStatus;

      try
      {
        // Read metadata from the same open file as the contents. The monitor
        // atomically replaces this file, so a separate path lookup could race the write.
        using var stream = new FileStream(_statusFile, FileMode.Open, FileAccess.Read,
          FileShare.ReadWrite | FileShare.Delete);
        var age = DateTime.UtcNow - File.GetLastWriteTimeUtc(stream.SafeFileHandle);

        if (age < TimeSpan.Zero || age >= _heartbeatTimeout)
        {
          return UnavailableStatus;
        }

        using var reader = new StreamReader(stream);
        var status = reader.ReadToEnd().Trim();
        return status is "Connected" or "Retrying" or "Disconnected" ? status : UnavailableStatus;
      }
      catch (FileNotFoundException)
      {
        return UnavailableStatus;
      }
      catch (DirectoryNotFoundException)
      {
        return UnavailableStatus;
      }
      catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
      {
        _logger.LogDebug(ex, "Unable to read monitor heartbeat from {Path}", _statusFile);
        return UnavailableStatus;
      }
    }
  }
}
