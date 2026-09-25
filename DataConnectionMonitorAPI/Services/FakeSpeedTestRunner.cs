namespace DataConnectionMonitorAPI
{
  public class FakeSpeedTestRunner : ISpeedTestRunner
  {
    public Task<SpeedTestResult> RunAsync(CancellationToken cancellationToken = default)
    {
      cancellationToken.ThrowIfCancellationRequested();

      var startedAt = DateTime.UtcNow;
      var result = new SpeedTestResult
      {
        StartedAt = startedAt,
        FinishedAt = startedAt.AddSeconds(1),
        DownloadMbps = 95.4,
        UploadMbps = 18.7,
        PingMs = 14.2,
        JitterMs = 2.1,
        PacketLossPercent = 0,
        Provider = "Fake ISP",
        ServerName = "Fake Speed Test Server",
        ServerLocation = "London, UK",
        Success = true
      };

      return Task.FromResult(result);
    }
  }
}
