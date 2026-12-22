namespace DataConnectionMonitorAPI
{
  public class Config
  {
    public string? DisconnectionsFile { get; set; }
    public string? LastSuccessfulConnectionFile { get; set; }
    public string? CurrentStatusFile { get; set; }
    public string? SpeedTestsFile { get; set; }
    public int MonitorHeartbeatTimeoutSeconds { get; set; } = 20;
    public int Port { get; set; }
  }
}
