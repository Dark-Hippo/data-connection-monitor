namespace DataConnectionMonitorAPI
{
  public interface ISpeedTestRunner
  {
    Task<SpeedTestResult> RunAsync(CancellationToken cancellationToken = default);
  }
}
