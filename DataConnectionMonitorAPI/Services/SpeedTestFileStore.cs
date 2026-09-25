using System.Globalization;
using CsvHelper;
using CsvHelper.Configuration;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  public class SpeedTestFileStore
  {
    private readonly ILogger<SpeedTestFileStore> _logger;
    private readonly string _speedTestsFile;
    private readonly SemaphoreSlim _fileLock = new(1, 1);

    public SpeedTestFileStore(ILogger<SpeedTestFileStore> logger, IOptions<Config> configuration)
    {
      _logger = logger;
      _speedTestsFile = configuration.Value.SpeedTestsFile ?? string.Empty;

      if (string.IsNullOrWhiteSpace(_speedTestsFile))
      {
        _logger.LogError("SpeedTestsFile is not set");
        throw new InvalidOperationException("SpeedTestsFile is not set");
      }
    }

    public async Task AppendAsync(SpeedTestResult result, CancellationToken cancellationToken = default)
    {
      await _fileLock.WaitAsync(cancellationToken);
      try
      {
        var directory = Path.GetDirectoryName(_speedTestsFile);
        if (!string.IsNullOrEmpty(directory))
        {
          Directory.CreateDirectory(directory);
        }

        await using var writer = new StreamWriter(_speedTestsFile, append: true);
        using var csv = new CsvWriter(writer, CreateCsvConfiguration());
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
        if (!File.Exists(_speedTestsFile))
        {
          _logger.LogInformation(
            "Speed tests file does not exist: {SpeedTestsFile}. Assuming no speed tests.",
            _speedTestsFile);
          return Array.Empty<SpeedTestResult>();
        }

        using var reader = new StreamReader(_speedTestsFile);
        using var csv = new CsvReader(reader, CreateCsvConfiguration());
        var results = new List<SpeedTestResult>();

        await foreach (var result in csv.GetRecordsAsync<SpeedTestResult>(cancellationToken))
        {
          results.Add(result);
        }

        return results;
      }
      catch (Exception ex)
      {
        _logger.LogError(ex, "Error reading speed tests file: {SpeedTestsFile}", _speedTestsFile);
        throw;
      }
      finally
      {
        _fileLock.Release();
      }
    }

    public async Task<SpeedTestResult?> GetLatestAsync(CancellationToken cancellationToken = default)
    {
      var results = await GetAllAsync(cancellationToken);
      return results.LastOrDefault();
    }

    private static CsvConfiguration CreateCsvConfiguration()
    {
      return new CsvConfiguration(CultureInfo.InvariantCulture)
      {
        HasHeaderRecord = false,
        Delimiter = ","
      };
    }
  }
}
