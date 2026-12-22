using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace DataConnectionMonitorAPI
{
  [ApiController]
  [Route("api/[controller]")]
  [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
  public class SpeedTestsController(SpeedTestService service, SpeedTestFileStore store, IOptions<Config> config) : ControllerBase
  {
    [HttpGet("status")]
    public ActionResult<SpeedTestStatus> GetStatus() => Ok(service.GetStatus());

    [HttpPost("run")]
    public IActionResult Run()
    {
      // A cross-origin form cannot supply the required custom header. Require
      // an actual matching Origin too (CLI clients can supply both explicitly).
      // This is a CSRF guard, not user authentication; trusted LAN only.
      if (!SpeedTestOriginPolicy.IsAllowed(Request, config.Value.SpeedTestsAllowedOrigin) ||
          Request.Headers["X-Speed-Test-Request"].Count != 1 ||
          Request.Headers["X-Speed-Test-Request"][0] != "1")
        return StatusCode(StatusCodes.Status403Forbidden);

      var outcome = service.TryStart();
      var status = service.GetStatus();
      return outcome switch
      {
        SpeedTestStartResult.Started => AcceptedAtAction(nameof(GetStatus), status),
        SpeedTestStartResult.Disabled => StatusCode(StatusCodes.Status403Forbidden, status),
        SpeedTestStartResult.Unavailable => StatusCode(StatusCodes.Status503ServiceUnavailable, status),
        SpeedTestStartResult.Busy => Conflict(status),
        SpeedTestStartResult.Cooldown => StatusCode(StatusCodes.Status429TooManyRequests, status),
        _ => StatusCode(StatusCodes.Status500InternalServerError)
      };
    }

    [HttpGet("latest")]
    public async Task<ActionResult<SpeedTestResult>> GetLatest(CancellationToken cancellationToken)
    {
      var result = await store.GetLatestAsync(cancellationToken);
      return result is null ? NotFound() : Ok(result);
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SpeedTestResult>>> Get(
      [FromQuery] int? limit, CancellationToken cancellationToken)
    {
      if (limit is <= 0 or > 1000) return BadRequest("Limit must be between 1 and 1000.");
      var results = await store.GetAllAsync(cancellationToken);
      return Ok(limit.HasValue ? results.TakeLast(limit.Value).ToArray() : results);
    }
  }
}
