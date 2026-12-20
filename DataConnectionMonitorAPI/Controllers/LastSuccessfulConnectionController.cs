using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  [ApiController]
  [Route("api/lastsuccessfulconnection")]
  public class LastSuccessfulConnectionController(
    ILogger<LastSuccessfulConnectionController> logger,
    IOptions<Config> configuration) : ControllerBase
  {
    [HttpGet]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public IActionResult Get()
    {
      var path = configuration.Value.LastSuccessfulConnectionFile;
      if (string.IsNullOrWhiteSpace(path))
      {
        logger.LogError("LastSuccessfulConnectionFile is not set");
        return Problem("Last successful connection file is not configured.");
      }

      try
      {
        // Do not prevent the monitor from updating the file while it is being read.
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        using var reader = new StreamReader(stream);
        var time = reader.ReadToEnd().Trim();

        return Ok(new { time = string.IsNullOrEmpty(time) ? null : time });
      }
      catch (FileNotFoundException)
      {
        return Ok(new { time = (string?)null });
      }
      catch (DirectoryNotFoundException)
      {
        return Ok(new { time = (string?)null });
      }
      catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
      {
        logger.LogError(ex, "Error reading last successful connection file {Path}", path);
        return Problem("Last successful connection is temporarily unavailable.",
          statusCode: StatusCodes.Status503ServiceUnavailable);
      }
    }
  }
}
