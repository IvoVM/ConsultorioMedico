namespace ClinicaSaaS.Services.Utilities;

public static class AuthClaims
{
    public const string SessionVersion = "session_version";
    public static string VersionOf(string? securityStamp) => Convert.ToHexString(
        System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(securityStamp ?? "")));

    public const string LoggedUserId = "_loggedUserId";
    public const string Role = "role";
    public const string TenantSlug = "tenant_slug";
    public const string MustChangePassword = "must_change_password";
}
