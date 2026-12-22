using System.Threading.Channels;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  public enum SpeedTestStartResult { Started, Disabled, Unavailable, Busy, Cooldown }

  public record SpeedTestStatus(bool Enabled, bool Ready, bool Running, int ServerId,
    DateTimeOffset? NextAllowedAt, DateTimeOffset? LastCompletedAt, string? Error);

  // The singleton owns scheduling for all callers. A browser request queues the
  // work and returns immediately; it does not own the test's cancellation token.
  public class SpeedTestService(
    ISpeedTestRunner runner,
    SpeedTestFileStore store,
    IOptions<Config> configuration,
    ILogger<SpeedTestService> logger) : BackgroundService
  {
    private readonly Config _config = configuration.Value;
    private readonly object _gate = new();
    private readonly Channel<bool> _queue = Channel.CreateBounded<bool>(1);
    private bool _ready;
    private bool _running;
    private DateTimeOffset? _lastCompletedAt;
    private string? _error;

    public SpeedTestStatus GetStatus()
    {
      lock (_gate)
      {
        return new SpeedTestStatus(_config.SpeedTestsEnabled, _ready, _running, _config.SpeedTestServerId,
          _lastCompletedAt?.AddSeconds(_config.SpeedTestCooldownSeconds), _lastCompletedAt, _error);
      }
    }

    public SpeedTestStartResult TryStart()
    {
      lock (_gate)
      {
        if (!_config.SpeedTestsEnabled) return SpeedTestStartResult.Disabled;
        if (!_ready) return SpeedTestStartResult.Unavailable;
        if (_running) return SpeedTestStartResult.Busy;
        if (_lastCompletedAt?.AddSeconds(_config.SpeedTestCooldownSeconds) > DateTimeOffset.UtcNow)
          return SpeedTestStartResult.Cooldown;

        _running = true;
        if (_queue.Writer.TryWrite(true)) return SpeedTestStartResult.Started;
        _running = false;
        return SpeedTestStartResult.Unavailable;
      }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
      try
      {
        if (_config.SpeedTestsEnabled && !SpeedTestOriginPolicy.IsValidOrigin(_config.SpeedTestsAllowedOrigin))
        {
          MarkUnavailable("Configure the allowed dashboard origin before enabling tests.");
          return;
        }

        // Restore the last attempt and its cooldown after a restart.
        var latest = await store.GetLatestAsync(stoppingToken);
        lock (_gate)
        {
          _lastCompletedAt = latest?.FinishedAt;
          _ready = true;
        }

        await foreach (var _ in _queue.Reader.ReadAllAsync(stoppingToken))
        {
          if (stoppingToken.IsCancellationRequested) break;

          var startedAt = DateTimeOffset.UtcNow;
          SpeedTestResult result;
          try
          {
            result = await runner.RunAsync(stoppingToken);
          }
          catch (SpeedTestException ex)
          {
            logger.LogWarning("Speed test failed: {Reason}", ex.Message);
            result = Failed(startedAt, ex.Message);
          }
          catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
          {
            result = Failed(startedAt, "Speed test interrupted by API shutdown.");
          }
          catch (Exception ex)
          {
            // Log only the exception type; CLI diagnostics can contain IP data.
            logger.LogError("Unexpected speed test failure: {Type}", ex.GetType().Name);
            result = Failed(startedAt, "Unable to run LibreSpeed.");
          }

          try
          {
            // Persist even a failed or gracefully interrupted test. Do not tie
            // the write to the initiating browser or the stopped runner.
            await store.AppendAsync(result);
            lock (_gate)
            {
              _lastCompletedAt = result.FinishedAt;
              _running = false;
            }
          }
          catch (Exception ex)
          {
            logger.LogError("Unable to persist speed test: {Type}", ex.GetType().Name);
            MarkUnavailable("Could not save the speed test result. Check the data mount.");
            break;
          }
        }
      }
      catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
      catch (Exception ex)
      {
        logger.LogError("Unable to initialise speed test history: {Type}", ex.GetType().Name);
        MarkUnavailable("Speed test history is unavailable. Check the data file.");
      }
      finally
      {
        _queue.Writer.TryComplete();
        lock (_gate)
        {
          _ready = false;
          _running = false;
        }
      }
    }

    private SpeedTestResult Failed(DateTimeOffset startedAt, string message) => new()
    {
      StartedAt = startedAt,
      FinishedAt = DateTimeOffset.UtcNow,
      ServerId = _config.SpeedTestServerId,
      Success = false,
      ErrorMessage = message
    };

    private void MarkUnavailable(string message)
    {
      lock (_gate)
      {
        _error = message;
        _ready = false;
        _running = false;
      }
    }
  }
}
