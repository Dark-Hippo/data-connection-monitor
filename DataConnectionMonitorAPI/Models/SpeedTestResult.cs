using CsvHelper.Configuration.Attributes;

namespace DataConnectionMonitorAPI
{
  public class SpeedTestResult
  {
    [Index(0), Format("O")]
    public DateTimeOffset StartedAt { get; set; }

    [Index(1), Format("O")]
    public DateTimeOffset FinishedAt { get; set; }

    [Index(2)]
    public double? DownloadMbps { get; set; }

    [Index(3)]
    public double? UploadMbps { get; set; }

    [Index(4)]
    public double? PingMs { get; set; }

    [Index(5)]
    public double? JitterMs { get; set; }

    [Index(6)]
    public double? PacketLossPercent { get; set; }

    [Index(7)]
    public long? BytesReceived { get; set; }

    [Index(8)]
    public long? BytesSent { get; set; }

    [Index(9)]
    public string? Provider { get; set; }

    [Index(10)]
    public string Engine { get; set; } = "LibreSpeed CLI";

    [Index(11)]
    public int ServerId { get; set; }

    [Index(12)]
    public string? ServerName { get; set; }

    [Index(13)]
    public string? ServerUrl { get; set; }

    [Index(14)]
    public bool Success { get; set; }

    [Index(15)]
    public string? ErrorMessage { get; set; }
  }
}
