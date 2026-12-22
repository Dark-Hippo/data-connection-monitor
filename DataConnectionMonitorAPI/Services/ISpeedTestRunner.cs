namespace DataConnectionMonitorAPI
{
  public interface ISpeedTestRunner
  {
    Task<SpeedTestResult> RunAsync(CancellationToken cancellationToken = default);
  }

  // A safe message for the API and CSV; do not include raw CLI output or IP information.
  public class SpeedTestException(string message) : Exception(message) { }
}
