import type { BackgroundKind, ClinicalEntryKind } from './clinical';
import { sessionStore, type Session } from './session';
import type { InvoiceStatus, LoginAccount, PaymentMethod, SmsConsentSource, VerificationChannel } from './status';

export const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5080';

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export type TokenDto = {
  token: string;
  email: string;
  name: string;
  role: string;
  tenantSlug?: string | null;
  mustChangePassword: boolean;
};

export type Clinic = { slug: string; name: string; setupRequired: boolean };
// The privacy notice a person reads before giving their data; its version is what they agree to.
export type PrivacyNotice = { version: string; clinic: string; phoneSummary: string; smsConsentText: string; smsNoticeId: string; smsNoticeReady: boolean; emailReady: boolean; whatsAppReady: boolean; whatsAppConsentText: string; sections: { title: string; body: string }[] };
export type Location = { id: string; name: string; address: string; isActive: boolean };
export type Specialty = { id: string; name: string };
export type Service = { id: string; locationId: string; name: string };
export enum AppointmentKind {
  Consulta = 'Consulta',
  Estudio = 'Estudio',
}

export type AppointmentType = { id: string; name: string; durationMinutes: number; specialtyId?: string | null; kind: AppointmentKind };
export type Insurer = { id: string; name: string };
export type BookingRequest = {
  id: string;
  name: string;
  phone: string;
  documentNumber: string;
  specialty: string;
  professional: string;
  appointmentType: string;
  start: string;
  insurer?: string | null;
  memberNumber?: string | null;
  status: string;
  rejectionReason?: string | null;
  previousStart?: string | null;
};
export type Professional = { id: string; firstName: string; lastName: string; email: string; licenseNumber?: string | null; specialtyId?: string | null };
export type Slot = {
  professionalId: string;
  professional: string;
  locationId: string;
  appointmentTypeId: string;
  appointmentType: string;
  start: string;
  end: string;
  insurers?: Insurer[];
};
export type Appointment = {
  id: string;
  patientId: string;
  patient: string;
  professionalId: string;
  professional: string;
  locationId: string;
  location: string;
  appointmentTypeId: string;
  appointmentType: string;
  start: string;
  end: string;
  status: string;
  visitReason?: string | null;
};
export type WaitlistEntry = {
  id: string;
  patientId: string;
  patient: string;
  professionalId?: string | null;
  locationId: string;
  specialtyId: string;
  status: string;
  createdAt: string;
  notes?: string | null;
};
export type Diagnosis = { id: string; code: string; name: string };
export type Encounter = {
  id: string;
  appointmentId: string;
  appointmentStart: string;
  patientId: string;
  patient: string;
  professionalId: string;
  note?: string | null;
  plan?: string | null;
  bloodPressure?: string | null;
  isClosed: boolean;
  createdAt: string;
  diagnoses: Diagnosis[];
  treatmentThrough?: string | null;
};
// One signed page (folio) of the clinical record. It is never edited: a mistake is fixed with a new page.
export type ClinicalEntry = {
  id: string;
  folio: number;
  kind: ClinicalEntryKind;
  recordedAt: string;
  signed: boolean;
  authorName: string;
  authorLicense?: string | null;
  specialtyName: string;
  text: string;
  plan?: string | null;
  diagnoses?: string | null;
  backgroundKind?: BackgroundKind | null;
  amendsFolio?: number | null;
};
export type BackgroundItem = { kind: BackgroundKind; text: string; folio: number; recordedAt: string; authorName: string };
export type HistorySpecialty = { id: string; name: string; encounters: number };
export type History = {
  patient: { id: string; historyNumber: number; name: string; documentNumber: string; birthDate: string; phone: string };
  specialty?: HistorySpecialty | null;
  specialties: HistorySpecialty[];
  background: BackgroundItem[];
  entries: ClinicalEntry[];
  brokenFolio?: number | null;
};
export type PatientCard = {
  patientId: string;
  firstName: string;
  lastName: string;
  documentNumber: string;
  birthDate: string;
  phone: string;
};
export type MedicalRecord = {
  patientId: string;
  historyNumber: number | null;
  firstName: string;
  lastName: string;
  email: string;
  documentNumber: string;
  birthDate: string;
  phone: string;
  healthInsurance?: string | null;
  memberNumber?: string | null;
  emergencyContact?: string | null;
  emergencyPhone?: string | null;
};
export type Fee = { id: string; appointmentTypeId: string; appointmentType: string; amount: number; effectiveFrom: string; payer?: string | null };
export type Invoice = {
  id: string;
  appointmentId: string;
  patientId: string;
  patient: string;
  professional: string;
  appointmentStart: string;
  total: number;
  insurer?: string | null;
  insurerAmount: number;
  patientAmount: number;
  paid: number;
  balance: number;
  status: InvoiceStatus;
  createdAt: string;
  pointOfSale?: number | null;
  number?: number | null;
  items: { description: string; quantity: number; unitPrice: number; amount: number }[];
  payments: { id: string; amount: number; method: PaymentMethod; paidAt: string }[];
};
export type AuditEntry = { id: string; action: string; entity: string; detail?: string | null; timestamp: string };
export type ScheduleBlock = { id: string; day: string; startTime: string; endTime: string; locationId: string; appointmentTypeId: string };

let refreshing: Promise<string | null> | null = null;

async function message(response: Response) {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? 'No se pudo completar la operación.';
  } catch {
    return 'No se pudo completar la operación.';
  }
}

async function refreshAccess() {
  const current = sessionStore.get();
  if (!current?.refresh) return null;
  if (!refreshing) {
    refreshing = (async () => {
      const response = await fetch(`${apiUrl}/api/acceso/renovar`, {
        method: 'POST',
        headers: { 'X-Refresh-Token': current.refresh },
      });
      if (!response.ok) {
        await sessionStore.clear();
        return null;
      }
      const body = (await response.json()) as TokenDto;
      const refresh = response.headers.get('x-refresh-token') ?? current.refresh;
      await sessionStore.save({ token: body.token, refresh, role: body.role, name: body.name, email: body.email });
      return body.token;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = auth ? sessionStore.get()?.token : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response = await fetch(`${apiUrl}${path}`, { ...init, headers });
  if (response.status === 401 && auth && token) {
    const next = await refreshAccess();
    if (next) {
      headers.set('Authorization', `Bearer ${next}`);
      response = await fetch(`${apiUrl}${path}`, { ...init, headers });
    }
  }
  if (!response.ok) throw new ApiError(await message(response));
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

async function sessionFrom(response: Response) {
  const body = (await response.json()) as TokenDto;
  if (!response.ok) throw new ApiError((body as { error?: string }).error ?? 'No se pudo ingresar.', response.status);
  if (body.mustChangePassword) return { temporary: true as const, token: body.token };
  const refresh = response.headers.get('x-refresh-token');
  if (!refresh) throw new ApiError('La API no devolvió la sesión. Reiniciá el servidor.');
  const session: Session = { token: body.token, refresh, role: body.role, name: body.name, email: body.email };
  await sessionStore.save(session);
  return session;
}

export async function login(documentNumber: string, password: string, account?: LoginAccount) {
  const response = await fetch(`${apiUrl}/api/acceso/ingreso`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentNumber, password, account }),
  });
  return sessionFrom(response);
}

export async function changeTemporaryPassword(token: string, password: string) {
  const response = await fetch(apiUrl + '/api/cuenta/clave', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ password }),
  });
  return sessionFrom(response);
}

export type RegistrationCode = { challengeId: string; resendAfterSeconds: number; simulated: boolean };
export function requestRecovery(email: string) {
  return request<RegistrationCode>('/api/acceso/recuperacion/codigo', {
    method: 'POST', body: JSON.stringify({ email }),
  }, false);
}

export function recoverPassword(body: { email: string; challengeId: string; code: string; password: string }) {
  return request<void>('/api/acceso/recuperacion', { method: 'POST', body: JSON.stringify(body) }, false);
}

type RegistrationContact = { channel: VerificationChannel; email?: string; documentNumber: string; phone: string; privacyVersion: string };

export function sendRegistrationCode(body: RegistrationContact & { smsAccepted: boolean; source: SmsConsentSource; smsNoticeId: string }) {
  return request<RegistrationCode>('/api/acceso/registro/codigo', {
    method: 'POST', body: JSON.stringify(body),
  }, false);
}

export async function register(body: RegistrationContact & {
  password: string;
  firstName: string;
  lastName: string;
  challengeId: string;
  code: string;
}) {
  const response = await fetch(`${apiUrl}/api/acceso/registro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return sessionFrom(response);
}

export async function logout() {
  const refresh = sessionStore.get()?.refresh;
  if (refresh) {
    await fetch(`${apiUrl}/api/acceso/salir`, { method: 'POST', headers: { 'X-Refresh-Token': refresh } }).catch(() => undefined);
  }
  await sessionStore.clear();
}

const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : '';
};

export type HistoryStatus = { opened: boolean; linked: boolean; verified: boolean; canLink: boolean; treatmentThrough?: string; name?: string; documentNumber?: string; birthDate?: string };
export type LinkStatus = { patientId: string; name: string; documentNumber: string; linked: boolean };
export type Activation = { code: string; expiresAt: string };
type VerifyPatient = { patientId: string; documentNumber: string; identityVerified: boolean };

export const api = {
  clinic: () => request<Clinic>('/api/clinica', {}, false),
  privacyNotice: () => request<PrivacyNotice>('/api/clinica/privacidad', {}, false),
  locations: () => request<Location[]>('/api/sedes', {}, false),
  saveLocation: (body: { name: string; address: string }, id?: string) =>
    request<Location>(id ? `/api/sedes/${id}` : '/api/sedes', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) }),
  services: () => request<Service[]>('/api/servicios'),
  saveService: (body: { locationId: string; name: string }) => request<Service>('/api/servicios', { method: 'POST', body: JSON.stringify(body) }),
  specialties: () => request<Specialty[]>('/api/especialidades', {}, false),
  saveSpecialty: (body: { name: string }, id?: string) =>
    request<Specialty>(id ? `/api/especialidades/${id}` : '/api/especialidades', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) }),
  types: () => request<AppointmentType[]>('/api/tipos-turno', {}, false),
  saveType: (body: { name: string; durationMinutes: number; specialtyId?: string | null; kind: AppointmentKind }, id?: string) =>
    request<AppointmentType>(id ? `/api/tipos-turno/${id}` : '/api/tipos-turno', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) }),
  professionals: (specialtyId?: string) => request<Professional[]>(`/api/profesionales${query({ specialtyId })}`, {}, false),
  assignSpecialty: (id: string, specialtyId: string | null) =>
    request<Professional>(`/api/profesionales/${id}/especialidad`, { method: 'PUT', body: JSON.stringify({ specialtyId }) }),
  importEmployees: (csv: string) => request<{ created: { documentNumber: string; temporaryPassword: string }[]; rejected: { row: number; reason: string }[] }>('/api/empleados/importar', { method: 'POST', body: JSON.stringify({ csv }) }),
  availability: (locationId: string, specialtyId: string, date: string, professionalId?: string) =>
    request<Slot[]>(`/api/disponibilidad${query({ locationId, specialtyId, date, professionalId })}`, {}, false),
  openDays: (specialtyId: string, year: number, month: number, appointmentTypeIds: string[]) => {
    const params = new URLSearchParams({ specialtyId, year: String(year), month: String(month) });
    for (const id of appointmentTypeIds) params.append('appointmentTypeIds', id);
    return request<string[]>(`/api/disponibilidad/dias?${params}`, {}, false);
  },
  professionalInsurers: (professionalId: string) => request<Insurer[]>(`/api/profesionales/${professionalId}/obras-sociales`, {}, false),
  closeAccount: (body: { password: string }) => request<void>('/api/cuenta/privacidad/cerrar-cuenta', { method: 'POST', body: JSON.stringify(body) }),
  addEmail: (body: { email: string; password: string; privacyVersion: string }) =>
    request<RegistrationCode>('/api/cuenta/correo/codigo', { method: 'POST', body: JSON.stringify(body) }),
  confirmEmail: (body: { email: string; challengeId: string; code: string; privacyVersion: string }) =>
    request<void>('/api/cuenta/correo', { method: 'POST', body: JSON.stringify(body) }),
  profile: () => request<{ firstName: string; lastName: string; documentNumber: string; phone: string; whatsAppAccepted: boolean; verifiedEmail?: string }>('/api/cuenta/perfil'),
  updateProfile: (body: { whatsAppAccepted?: boolean; privacyVersion?: string; firstName: string; lastName: string; phone: string }) =>
    request<{ firstName: string; lastName: string; documentNumber: string; phone: string; whatsAppAccepted: boolean; verifiedEmail?: string }>('/api/cuenta/perfil', { method: 'PUT', body: JSON.stringify(body) }),
  createRequest: (body: {
    specialtyId: string;
    professionalId: string;
    locationId: string;
    appointmentTypeId: string;
    start: string;
    name: string;
    phone: string;
    documentNumber: string;
    insurerId?: string | null;
    memberNumber?: string | null;
    privacyVersion: string | null;
  }) => request<BookingRequest>('/api/solicitudes', { method: 'POST', body: JSON.stringify(body) }),
  myRequests: () => request<BookingRequest[]>('/api/solicitudes/mias'),
  book: (body: { patientId?: string | null; professionalId: string; locationId: string; appointmentTypeId: string; start: string; visitReason?: string | null }) =>
    request<Appointment>('/api/turnos', { method: 'POST', body: JSON.stringify(body) }),
  day: (date: string, professionalId?: string) => request<Appointment[]>(`/api/turnos${query({ date, professionalId })}`),
  mine: () => request<Appointment[]>('/api/turnos/mios'),
  cancel: (id: string) => request<Appointment>(`/api/turnos/${id}/cancelar`, { method: 'POST' }),
  checkIn: (id: string) => request<Appointment>(`/api/turnos/${id}/admitir`, { method: 'POST' }),
  reschedule: (id: string, start: string) => request<Appointment>(`/api/turnos/${id}/reprogramar`, { method: 'POST', body: JSON.stringify({ start }) }),
  waitlist: () => request<WaitlistEntry[]>('/api/lista-espera'),
  joinWaitlist: (body: { patientId?: string | null; professionalId?: string | null; locationId: string; specialtyId: string; notes?: string | null }) =>
    request<WaitlistEntry>('/api/lista-espera', { method: 'POST', body: JSON.stringify(body) }),
  assignWaitlist: (id: string, start: string, appointmentTypeId: string) =>
    request<Appointment>(`/api/lista-espera/${id}/asignar`, { method: 'POST', body: JSON.stringify({ start, appointmentTypeId }) }),
  diagnoses: (q: string) => request<Diagnosis[]>(`/api/diagnosticos${query({ q })}`),
  encounterFor: (appointmentId: string) => request<Encounter | undefined>(`/api/encuentros/turno/${appointmentId}`),
  saveEncounter: (body: { appointmentId: string; note?: string | null; plan?: string | null; bloodPressure?: string | null; heartRate?: number | null; temperature?: number | null; weightKg?: number | null; treatmentThrough?: string | null; diagnosisIds: string[] }) =>
    request<Encounter>('/api/encuentros', { method: 'POST', body: JSON.stringify(body) }),
  signEncounter: (id: string, password: string) =>
    request<ClinicalEntry>(`/api/encuentros/${id}/firmar`, { method: 'POST', body: JSON.stringify({ password }) }),
  historyStatus: (patientId?: string) => request<HistoryStatus>('/api/historia/estado' + query({ patientId })),
  openHistory: (body: VerifyPatient & { confirmCreation: boolean; emergencyReason?: string }) =>
    request<number>('/api/historia/abrir', { method: 'POST', body: JSON.stringify(body) }),
  issueActivation: () => request<Activation>('/api/historia/codigo', { method: 'POST' }),
  deskLinkStatus: (appointmentId: string) => request<LinkStatus>('/api/historia/vinculacion/' + appointmentId),
  activateHistory: (body: VerifyPatient & { code: string; appointmentId?: string }) => request<void>('/api/historia/activar', { method: 'POST', body: JSON.stringify(body) }),
  endTreatment: (patientId: string) => request<void>('/api/historia/seguimiento/' + patientId + '/finalizar', { method: 'POST' }),
  history: (patientId?: string, specialtyId?: string) => request<History>(`/api/historia${query({ patientId, specialtyId })}`),
  searchPatients: (q: string) => request<PatientCard[]>(`/api/pacientes${query({ q })}`),
  createPatient: (body: { patientInformed: boolean; firstName: string; lastName: string; documentNumber: string; birthDate: string; phone: string; healthInsurance?: string; memberNumber?: string; emergencyContact?: string; emergencyPhone?: string }) =>
    request<{ patient: MedicalRecord; temporaryPassword: string }>('/api/pacientes', { method: 'POST', body: JSON.stringify(body) }),
  record: (patientId: string) => request<MedicalRecord>(`/api/historias-medicas/${patientId}`),
  saveRecord: (patientId: string, body: Omit<MedicalRecord, 'patientId' | 'email'>) =>
    request<MedicalRecord>(`/api/historias-medicas/${patientId}`, { method: 'PUT', body: JSON.stringify(body) }),
  schedule: (professionalId: string) => request<ScheduleBlock[]>(`/api/agendas${query({ professionalId })}`),
  saveSchedule: (professionalId: string, blocks: ScheduleBlock[]) =>
    request<ScheduleBlock[]>('/api/agendas', { method: 'PUT', body: JSON.stringify({ professionalId, blocks }) }),
  fees: () => request<Fee[]>('/api/aranceles'),
  createFee: (appointmentTypeId: string, amount: number, effectiveFrom: string) =>
    request<Fee>('/api/aranceles', { method: 'POST', body: JSON.stringify({ appointmentTypeId, amount, effectiveFrom }) }),
  invoices: () => request<Invoice[]>('/api/comprobantes'),
  myInvoices: () => request<Invoice[]>('/api/comprobantes/mios'),
  // Without an amount the payment covers the whole balance.
  pay: (id: string, method: PaymentMethod, amount?: number) =>
    request<Invoice>(`/api/comprobantes/${id}/pagar`, { method: 'POST', body: JSON.stringify({ method, amount }) }),
  audit: () => request<AuditEntry[]>('/api/auditoria'),
};

export const statusLabel: Record<string, string> = {
  Booked: 'Reservado',
  CheckedIn: 'En sala de espera',
  InProgress: 'En atención',
  Completed: 'Atendido',
  Cancelled: 'Cancelado',
  NoShow: 'Ausente',
  Rescheduled: 'Reprogramado',
  Pending: 'En espera',
  Offered: 'Ofrecido',
  Accepted: 'Asignado',
};

export function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function hora(iso: string) {
  return new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

export function fechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

export function diaLargo(date = new Date()) {
  return new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}
