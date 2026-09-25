using CsvHelper.Configuration.Attributes;

namespace DataConnectionMonitorAPI
{
  public class SpeedTestResult
  {
    [Index(0)]
    [Format("O")]
    public DateTime StartedAt { get; set; }

    [Index(1)]
    [Format("O")]
    public DateTime FinishedAt { get; set; }

    [Index(2)]
    public double DownloadMbps { get; set; }

    [Index(3)]
    public double UploadMbps { get; set; }

    [Index(4)]
    public double PingMs { get; set; }

    [Index(5)]
    public double JitterMs { get; set; }

    [Index(6)]
    public double PacketLossPercent { get; set; }

    [Index(7)]
    public string Provider { get; set; } = string.Empty;

    [Index(8)]
    public string ServerName { get; set; } = string.Empty;

    [Index(9)]
    public string ServerLocation { get; set; } = string.Empty;

    [Index(10)]
    public bool Success { get; set; }

    [Index(11)]
    public string? ErrorMessage { get; set; }
  }
}
