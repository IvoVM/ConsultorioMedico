export const privacyLabels = {
  kinds: { Access: 'Acceso a datos', Correction: 'Rectificación', Update: 'Actualización', Erasure: 'Supresión', Withdrawal: 'Retiro de consentimiento' },
  states: { Pending: 'Pendiente', Reviewing: 'En revisión', Resolved: 'Resuelta', Rejected: 'Rechazada' },
  origins: { Web: 'Web', Mobile: 'App móvil', Reception: 'Recepción', Email: 'Correo', Administration: 'Administración' },
  actions: { NoticePresented: 'Aviso presentado', TermsAccepted: 'Términos aceptados', WhatsAppEnabled: 'WhatsApp autorizado', WhatsAppDisabled: 'WhatsApp desactivado' },
  areas: { ClinicalRecords: 'Historias clínicas', Invoices: 'Comprobantes', AccessLogs: 'Registros de acceso', Backups: 'Copias de seguridad', Termination: 'Fin del servicio', Permissions: 'Permisos de WhatsApp', RightsRequests: 'Solicitudes de privacidad' },
  hint: 'Indicá qué dato querés consultar o corregir, por ejemplo DNI o fecha de nacimiento. No incluyas documentos, contraseñas ni información médica.',
};

export enum PrivacyAction {
  NoticePresented = "NoticePresented",
  TermsAccepted = "TermsAccepted",
  WhatsAppEnabled = "WhatsAppEnabled",
  WhatsAppDisabled = "WhatsAppDisabled",
}

export enum PrivacyRequestKind {
  Access = "Access",
  Correction = "Correction",
  Update = "Update",
  Erasure = "Erasure",
  Withdrawal = "Withdrawal",
}

export enum PrivacyRequestState {
  Pending = "Pending",
  Reviewing = "Reviewing",
  Resolved = "Resolved",
  Rejected = "Rejected",
}

export enum PrivacyOrigin {
  Web = "Web",
  Mobile = "Mobile",
  Reception = "Reception",
  Email = "Email",
  Administration = "Administration",
}

export enum RetentionArea {
  ClinicalRecords = "ClinicalRecords",
  Invoices = "Invoices",
  AccessLogs = "AccessLogs",
  Backups = "Backups",
  Termination = "Termination",
  Permissions = "Permissions",
  RightsRequests = "RightsRequests",
}

export interface PrivacyEventDto {
  action: PrivacyAction;
  version: string;
  origin: PrivacyOrigin;
  at: string;
  lastDigits?: string | null;
}

export interface PrivacyRequestDto {
  id: string;
  kind: PrivacyRequestKind;
  state: PrivacyRequestState;
  origin: PrivacyOrigin;
  applicant: string;
  detail: string;
  submittedAt: string;
  due: string;
  overdue: boolean;
  response?: string | null;
  answeredAt?: string | null;
  linkedPatientId?: string | null;
}

export interface NewPrivacyRequest {
  kind: PrivacyRequestKind;
  detail: string;
  origin: PrivacyOrigin;
  applicant?: string | null;
  received?: string | null;
}

export interface ReviewPrivacyRequest {
  id: string;
  state: PrivacyRequestState;
  identityVerified: boolean;
  response?: string | null;
}

export interface EditionDto {
  version: string;
  archivedAt: string;
}

export interface RetentionDto {
  area: RetentionArea;
  policy: string;
  nextReview?: string | null;
  evidence?: string | null;
  due: boolean;
}

export interface ReviewRetention {
  area: RetentionArea;
  evidence: string;
  nextReview: string;
}

export interface PrivacyDeskDto {
  requests: PrivacyRequestDto[];
  editions: EditionDto[];
  retention: RetentionDto[];
}
