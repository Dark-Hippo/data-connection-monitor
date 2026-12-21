namespace DataConnectionMonitorAPI
{
  public static class HubOriginPolicy
  {
    public static bool IsAllowed(HttpRequest request)
    {
      // Non-browser clients (local diagnostics and integration tests) may
      // omit Origin. This policy is not authentication.
      if (!request.Headers.TryGetValue("Origin", out var origins))
      {
        return true;
      }

      // The browser supplies one serialized HTTP(S) origin, not a list,
      // an opaque origin ("null"), credentials or an arbitrary URL.
      if (origins.Count != 1 ||
          !Uri.TryCreate(origins[0], UriKind.Absolute, out var origin) ||
          (origin.Scheme != Uri.UriSchemeHttp && origin.Scheme != Uri.UriSchemeHttps) ||
          !string.IsNullOrEmpty(origin.UserInfo) ||
          origin.AbsolutePath != "/" ||
          !string.IsNullOrEmpty(origin.Query) ||
          !string.IsNullOrEmpty(origin.Fragment))
      {
        return false;
      }

      // The proxies preserve the original Host. Compare parsed scheme,
      // host and effective port so aliases such as an explicit :80 work.
      // Only HTTP is configured for deployment; no untrusted forwarded
      // headers are used to infer the public origin.
      if (!request.Host.HasValue ||
          !Uri.TryCreate($"{request.Scheme}://{request.Host.Value}", UriKind.Absolute, out var expected))
      {
        return false;
      }

      return string.Equals(origin.Scheme, expected.Scheme, StringComparison.OrdinalIgnoreCase) &&
        string.Equals(origin.IdnHost, expected.IdnHost, StringComparison.OrdinalIgnoreCase) &&
        origin.Port == expected.Port;
    }
  }
}
