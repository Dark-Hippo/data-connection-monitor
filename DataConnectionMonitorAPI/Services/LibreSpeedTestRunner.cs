using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  public class LibreSpeedTestRunner(IOptions<Config> configuration) : ISpeedTestRunner
  {
    private readonly Config _config = configuration.Value;

    public async Task<SpeedTestResult> RunAsync(CancellationToken cancellationToken = default)
    {
      var startedAt = DateTimeOffset.UtcNow;
      using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
      timeout.CancelAfter(TimeSpan.FromSeconds(_config.SpeedTestTimeoutSeconds));

      var startInfo = new ProcessStartInfo
      {
        FileName = "librespeed-cli",
        UseShellExecute = false,
        RedirectStandardOutput = true,
        RedirectStandardError = true,
        CreateNoWindow = true
      };
      foreach (var arg in new[] { "--server", _config.SpeedTestServerId.ToString(CultureInfo.InvariantCulture),
        "--json", "--no-icmp", "--secure", "--duration", "15" })
      {
        startInfo.ArgumentList.Add(arg);
      }

      using var process = new Process { StartInfo = startInfo };
      timeout.Token.ThrowIfCancellationRequested();
      if (!process.Start())
      {
        throw new SpeedTestException("Could not start LibreSpeed CLI.");
      }

      // Drain both streams concurrently to avoid deadlocking the child process.
      // stderr may contain identifying information; never expose or persist it.
      var stdout = process.StandardOutput.ReadToEndAsync();
      var stderr = process.StandardError.ReadToEndAsync();

      try
      {
        await process.WaitForExitAsync(timeout.Token);
        var output = await stdout;
        await stderr;
        if (process.ExitCode != 0)
        {
          throw new SpeedTestException($"LibreSpeed exited with code {process.ExitCode}.");
        }
        return LibreSpeedResultParser.Parse(output, _config.SpeedTestServerId, startedAt, DateTimeOffset.UtcNow);
      }
      catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
      {
        throw new SpeedTestException("Speed test timed out.");
      }
      finally
      {
        // A timed-out or cancelled test must not keep transferring data.
        if (!process.HasExited)
        {
          try { process.Kill(entireProcessTree: true); }
          catch (InvalidOperationException) { /* Process exited in the meantime. */ }
        }
        await process.WaitForExitAsync();
        await Task.WhenAll(stdout, stderr);
      }
    }
  }

  public static class LibreSpeedResultParser
  {
    public static SpeedTestResult Parse(string json, int serverId, DateTimeOffset startedAt, DateTimeOffset finishedAt)
    {
      try
      {
        using var document = JsonDocument.Parse(json);
        var root = document.RootElement;
        if (root.ValueKind != JsonValueKind.Array || root.GetArrayLength() != 1)
          throw new SpeedTestException("Expected exactly one LibreSpeed result.");

        var result = root[0];
        if (result.ValueKind != JsonValueKind.Object)
          throw new SpeedTestException("Invalid LibreSpeed result.");

        var download = Number(result, "download");
        var upload = Number(result, "upload");
        var received = Bytes(result, "bytes_received");
        var sent = Bytes(result, "bytes_sent");
        var serverName = NestedText(result, "server", "name");
        var serverUrl = NestedText(result, "server", "url");

        // Older CLI versions may report zero throughput on a failed transfer
        // even when the process exits successfully. Do not count such results.
        if (download is null or <= 0 || upload is null or <= 0 ||
            received is null or <= 0 || sent is null or <= 0 ||
            serverName is null || serverUrl is null)
          throw new SpeedTestException("LibreSpeed returned an incomplete or unsuccessful transfer.");

        return new SpeedTestResult
        {
          StartedAt = startedAt.ToUniversalTime(),
          FinishedAt = finishedAt.ToUniversalTime(),
          DownloadMbps = download,
          UploadMbps = upload,
          PingMs = Number(result, "ping"),
          JitterMs = Number(result, "jitter"),
          PacketLossPercent = null, // Not reported by this engine.
          BytesReceived = received,
          BytesSent = sent,
          Provider = NestedText(result, "client", "org"),
          ServerId = serverId,
          ServerName = serverName,
          ServerUrl = serverUrl,
          Success = true
        };
      }
      catch (JsonException)
      {
        throw new SpeedTestException("LibreSpeed returned invalid JSON.");
      }
    }

    private static double? Number(JsonElement item, string name) =>
      item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number &&
      value.TryGetDouble(out var number) && double.IsFinite(number) && number >= 0 ? number : null;

    private static long? Bytes(JsonElement item, string name) =>
      item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number &&
      value.TryGetInt64(out var number) && number >= 0 ? number : null;

    private static string? NestedText(JsonElement item, string parent, string name)
    {
      if (!item.TryGetProperty(parent, out var nested) || nested.ValueKind != JsonValueKind.Object ||
          !nested.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String)
        return null;
      var text = value.GetString()?.Trim();
      return string.IsNullOrEmpty(text) ? null : text;
    }
  }
}
