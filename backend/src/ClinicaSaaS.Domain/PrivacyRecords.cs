namespace ClinicaSaaS.Domain;

public enum PrivacyAction { NoticePresented, TermsAccepted, WhatsAppEnabled, WhatsAppDisabled }
public enum PrivacyRequestKind { Access, Correction, Update, Erasure, Withdrawal }
public enum PrivacyRequestState { Pending, Reviewing, Resolved, Rejected }
public enum PrivacyOrigin { Web, Mobile, Reception, Email, Administration }
public enum RetentionArea { ClinicalRecords, Invoices, AccessLogs, Backups, Termination, Permissions, RightsRequests }

public sealed class LegalEdition
{
    public string Version { get; init; } = "";
    public string Content { get; init; } = "";
    public DateTimeOffset ArchivedAt { get; init; }
}

public sealed class PrivacyEvent
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public PrivacyAction Action { get; init; }
    public string Version { get; init; } = "";
    public PrivacyOrigin Origin { get; init; }
    public DateTimeOffset At { get; init; }
    public string? LastDigits { get; init; }
}

public sealed class PrivacyRequest
{
    public Guid Id { get; init; }
    public Guid? UserId { get; init; }
    public string Applicant { get; init; } = "";
    public PrivacyRequestKind Kind { get; init; }
    public PrivacyOrigin Origin { get; init; }
    public PrivacyRequestState State { get; set; }
    public string Detail { get; init; } = "";
    public DateTimeOffset SubmittedAt { get; init; }
    public DateOnly Due { get; init; }
    public DateTimeOffset? VerifiedAt { get; set; }
    public Guid? VerifiedBy { get; set; }
    public string? Response { get; set; }
    public DateTimeOffset? AnsweredAt { get; set; }
    public Guid? AnsweredBy { get; set; }
}

public sealed class RetentionReview
{
    public Guid Id { get; init; }
    public RetentionArea Area { get; init; }
    public DateTimeOffset At { get; init; }
    public Guid By { get; init; }
    public DateOnly NextReview { get; init; }
    public string Evidence { get; init; } = "";
}
