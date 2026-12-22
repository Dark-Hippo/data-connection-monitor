namespace DataConnectionMonitorAPI
{
  public static class SpeedTestOriginPolicy
  {
    public static bool IsValidOrigin(string? value) => Parse(value) is not null;

    public static bool IsAllowed(HttpRequest request, string? allowedOrigin)
    {
      if (!request.Headers.TryGetValue("Origin", out var origins) || origins.Count != 1 ||
          !HubOriginPolicy.IsAllowed(request))
        return false;

      var actual = Parse(origins[0]);
      var allowed = Parse(allowedOrigin);
      return actual is not null && allowed is not null &&
        string.Equals(actual.Scheme, allowed.Scheme, StringComparison.OrdinalIgnoreCase) &&
        string.Equals(actual.IdnHost, allowed.IdnHost, StringComparison.OrdinalIgnoreCase) &&
        actual.Port == allowed.Port;
    }

    private static Uri? Parse(string? value) =>
      Uri.TryCreate(value, UriKind.Absolute, out var origin) &&
      (origin.Scheme == Uri.UriSchemeHttp || origin.Scheme == Uri.UriSchemeHttps) &&
      string.IsNullOrEmpty(origin.UserInfo) && origin.AbsolutePath == "/" &&
      string.IsNullOrEmpty(origin.Query) && string.IsNullOrEmpty(origin.Fragment) && !string.IsNullOrEmpty(origin.Host)
        ? origin : null;
  }
}
