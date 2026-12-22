using System.Globalization;
using CsvHelper;
using CsvHelper.Configuration;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  // One store for one API instance, with serialized reads and appends.
  public class SpeedTestFileStore(IOptions<Config> configuration)
  {
    private readonly string _path = configuration.Value.SpeedTestsFile;
    private readonly SemaphoreSlim _fileLock = new(1, 1);

    private static CsvConfiguration CreateConfiguration() => new(CultureInfo.InvariantCulture)
    {
      HasHeaderRecord = true,
      Delimiter = ","
    };

    public async Task AppendAsync(SpeedTestResult result, CancellationToken cancellationToken = default)
    {
      await _fileLock.WaitAsync(cancellationToken);
      try
      {
        var directory = Path.GetDirectoryName(_path);
        if (!string.IsNullOrEmpty(directory)) Directory.CreateDirectory(directory);
        var needsHeader = !File.Exists(_path) || new FileInfo(_path).Length == 0;
        await using var writer = new StreamWriter(_path, append: true);
        using var csv = new CsvWriter(writer, CreateConfiguration());
        if (needsHeader)
        {
          csv.WriteHeader<SpeedTestResult>();
          await csv.NextRecordAsync();
        }

        csv.WriteRecord(result);
        await csv.NextRecordAsync();
        await writer.FlushAsync(cancellationToken);
      }
      finally
      {
        _fileLock.Release();
      }
    }

    public async Task<IReadOnlyList<SpeedTestResult>> GetAllAsync(CancellationToken cancellationToken = default)
    {
      await _fileLock.WaitAsync(cancellationToken);
      try
      {
        if (!File.Exists(_path) || new FileInfo(_path).Length == 0)
          return Array.Empty<SpeedTestResult>();

        using var reader = new StreamReader(_path);
        using var csv = new CsvReader(reader, CreateConfiguration());
        var results = new List<SpeedTestResult>();
        await foreach (var result in csv.GetRecordsAsync<SpeedTestResult>(cancellationToken))
        {
          // CSV has an empty field for unavailable strings. Preserve nulls at the API boundary.
          result.Provider = EmptyToNull(result.Provider);
          result.ServerName = EmptyToNull(result.ServerName);
          result.ServerUrl = EmptyToNull(result.ServerUrl);
          result.ErrorMessage = EmptyToNull(result.ErrorMessage);
          results.Add(result);
        }

        return results;
      }
      finally
      {
        _fileLock.Release();
      }
    }

    private static string? EmptyToNull(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;

    public async Task<SpeedTestResult?> GetLatestAsync(CancellationToken cancellationToken = default)
    {
      var results = await GetAllAsync(cancellationToken);
      return results.LastOrDefault();
    }
  }
}
