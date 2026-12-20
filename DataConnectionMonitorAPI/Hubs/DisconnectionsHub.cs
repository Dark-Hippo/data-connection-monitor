using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
    public class DisconnectionsHub(ILogger<DisconnectionsHub> logger, IOptions<Config> configuration) : Hub
    {
        private readonly ILogger<DisconnectionsHub> _logger = logger;

        // Read the saved state when a client connects or reconnects. The monitor
        // may already be offline and therefore not writing new status events.
        public string? GetCurrentConnectionStatus()
        {
            var path = configuration.Value.CurrentStatusFile;
            if (string.IsNullOrWhiteSpace(path))
            {
                _logger.LogWarning("CurrentStatusFile is not configured");
                return null;
            }

            try
            {
                using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                using var reader = new StreamReader(stream);
                var status = reader.ReadToEnd().Trim();

                return status is "Connected" or "Retrying" or "Disconnected" ? status : null;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger.LogWarning(ex, "Unable to read current status file {Path}", path);
                return null;
            }
        }

        public override async Task OnConnectedAsync()
        {
            _logger.LogInformation("Client connected {client}", Context.ConnectionId);
            await base.OnConnectedAsync();
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            _logger.LogInformation("Client disconnected {client}", Context.ConnectionId);
            await base.OnDisconnectedAsync(exception);
        }
    }
}