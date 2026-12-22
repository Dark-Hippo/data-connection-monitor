using DataConnectionMonitorAPI;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

// The default builder loads appsettings, environment-specific settings and
// environment variables (Config__*), in precedence order.
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddSignalR();
builder.Services.AddHostedService<LastSuccessfulConnectionService>();
builder.Services.AddSingleton<MonitorStatusReader>();
builder.Services.AddHostedService<CurrentConnectionStatusService>();
builder.Services.AddOptions<Config>()
    .Bind(builder.Configuration.GetSection("Config"))
    .Validate(config => !string.IsNullOrWhiteSpace(config.SpeedTestsFile)
        && config.SpeedTestServerId > 0
        && config.SpeedTestTimeoutSeconds is >= 2 and <= 300
        && config.SpeedTestCooldownSeconds is >= 1 and <= 86400,
        "Invalid speed test configuration.")
    .ValidateOnStart();
builder.Services.AddSingleton<ISpeedTestRunner, LibreSpeedTestRunner>();
builder.Services.AddSingleton<SpeedTestFileStore>();
builder.Services.AddSingleton<SpeedTestService>();
builder.Services.AddHostedService<SpeedTestService>(sp => sp.GetRequiredService<SpeedTestService>());
builder.Services.AddControllers();

var app = builder.Build();

var configuration = app.Services.GetRequiredService<IOptions<Config>>().Value;
app.Urls.Add($"http://*:{configuration.Port}");

// CORS is not needed: the UI and API share an origin through Nginx or Vite.
// WebSockets do not enforce CORS, so validate browser origins independently.
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/disconnections-hub", StringComparison.OrdinalIgnoreCase)
        && !HubOriginPolicy.IsAllowed(context.Request))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }

    await next(context);
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapControllers();
app.MapHub<DisconnectionsHub>("/disconnections-hub");

app.Run();
