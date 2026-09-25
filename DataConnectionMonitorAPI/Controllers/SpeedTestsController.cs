using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;

namespace DataConnectionMonitorAPI
{
  [EnableCors("AllowAllOrigins")]
  [ApiController]
  [Route("api/[controller]")]
  public class SpeedTestsController : ControllerBase
  {
    private readonly ISpeedTestRunner _speedTestRunner;
    private readonly SpeedTestFileStore _speedTestFileStore;

    public SpeedTestsController(
      ISpeedTestRunner speedTestRunner,
      SpeedTestFileStore speedTestFileStore)
    {
      _speedTestRunner = speedTestRunner;
      _speedTestFileStore = speedTestFileStore;
    }

    [HttpPost("run")]
    public async Task<ActionResult<SpeedTestResult>> Run(CancellationToken cancellationToken)
    {
      var result = await _speedTestRunner.RunAsync(cancellationToken);
      await _speedTestFileStore.AppendAsync(result, cancellationToken);

      return CreatedAtAction(nameof(GetLatest), result);
    }

    [HttpGet("latest")]
    public async Task<ActionResult<SpeedTestResult>> GetLatest(CancellationToken cancellationToken)
    {
      var result = await _speedTestFileStore.GetLatestAsync(cancellationToken);
      if (result is null)
      {
        return NotFound();
      }

      return Ok(result);
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SpeedTestResult>>> Get(CancellationToken cancellationToken)
    {
      var results = await _speedTestFileStore.GetAllAsync(cancellationToken);
      return Ok(results);
    }
  }
}
