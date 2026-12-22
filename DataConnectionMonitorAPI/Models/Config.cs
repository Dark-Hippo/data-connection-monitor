namespace DataConnectionMonitorAPI
{
  public class Config
  {
    public string? DisconnectionsFile { get; set; }
    public string? LastSuccessfulConnectionFile { get; set; }
    public string? CurrentStatusFile { get; set; }
    public int MonitorHeartbeatTimeoutSeconds { get; set; } = 20;
    public string SpeedTestsFile { get; set; } = "data/speedTests-real.csv";
    public bool SpeedTestsEnabled { get; set; } = false;
    public string? SpeedTestsAllowedOrigin { get; set; }
    public int SpeedTestServerId { get; set; } = 49;
    public int SpeedTestTimeoutSeconds { get; set; } = 90;
    public int SpeedTestCooldownSeconds { get; set; } = 300;
    public int Port { get; set; }
  }
}