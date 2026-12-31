import { PrivacyOrigin, type PrivacyEventDto, type PrivacyRequestDto, type PrivacyDeskDto, type NewPrivacyRequest, type ReviewPrivacyRequest, type ReviewRetention } from './privacy';
import type { ConsentKind, ConsentChannel, ClinicalAccessAction } from './status';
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

export type Clinic = { slug: string; name: string; billingEnabled: boolean; fiscalEnabled: boolean; setupRequired: boolean };
export type ControllerDetails = {
  clinicName: string; name: string; taxId: string; address: string; locality: string;
  province: string; email: string; privacyContact?: string | null; revision: number;
};
export type PrivacyCenter = {
  events: PrivacyEventDto[]; requests: PrivacyRequestDto[]; whatsAppActive: boolean;
  noticeVersion: string; acceptedCurrent: boolean;
  consents: { kind: ConsentKind; channel: ConsentChannel; noticeVersion: string; at: string }[];
};
export type ClinicalAccess = { at: string; userName: string; action: ClinicalAccessAction; detail?: string };
export type SignatureStamp = { name: string; specialty: string; license?: string; hasImage: boolean; uploadedAt?: string };
export type Profile = {
  firstName: string; lastName: string; documentNumber: string; phone: string;
  whatsAppAccepted: boolean; verifiedEmail?: string; photo?: string | null;
};
export type AppointmentChange = { id: string; at: string; start: string; status: string; professional: string; by?: string };
export type PrivacyNotice = { terms: string; termsVersion: string; version: string; clinic: string; phoneSummary: string; smsConsentText: string; smsNoticeId: string; smsNoticeReady: boolean; emailReady: boolean; whatsAppReady: boolean; whatsAppConsentText: string; sections: { title: string; body: string }[] };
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
  location: string;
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
  insurer?: string; memberNumber?: string; coverageAccepted?: boolean | null;
  room?: string; specialty?: string; isOverbook: boolean;
  visitReason?: string | null;
};
export type WaitlistEntry = {
  specialty: string;
  professional?: string;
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
  heartRate?: number | null;
  temperature?: number | null;
  weightKg?: number | null;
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
  bloodPressure?: string; heartRate?: number; temperature?: number; weightKg?: number;
  backgroundKind?: BackgroundKind | null;
  hasAttachment: boolean;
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
  fiscalSimulated: boolean;
  pointOfSale?: number | null;
  number?: number | null;
  items: { description: string; quantity: number; unitPrice: number; amount: number }[];
  payments: { id: string; amount: number; method: PaymentMethod; paidAt: string }[];
};
export type AuditEntry = { id: string; action: string; entity: string; detail?: string | null; timestamp: string };
export type Room = { id: string; locationId: string; name: string; isActive: boolean };
export type ScheduleBlock = { roomId?: string | null; id: string; day: string; startTime: string; endTime: string; locationId: string; appointmentTypeId: string };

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
      if (sessionStore.get()?.refresh !== current.refresh) return null;
      if (!response.ok) {
        await sessionStore.clear();
        return null;
      }
      const body = (await response.json()) as TokenDto;
      if (sessionStore.get()?.refresh !== current.refresh) return null;
      const refresh = response.headers.get('x-refresh-token') ?? current.refresh;
      await sessionStore.save({ token: body.token, refresh, role: body.role, name: body.name, email: body.email });
      return body.token;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function fetchResponse(path: string, init: RequestInit = {}, auth = true) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const session = auth ? sessionStore.get() : null;
  const token = session?.token;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response = await fetch(`${apiUrl}${path}`, { ...init, headers });
  if (response.status === 401 && auth && token) {
    const active = sessionStore.get();
    const next = active?.token === token ? await refreshAccess() : active?.token;
    if (next && sessionStore.get()?.token === next && sessionStore.get()?.email === session.email) {
      headers.set('Authorization', `Bearer ${next}`);
      response = await fetch(`${apiUrl}${path}`, { ...init, headers });
    }
  }
  if (session && sessionStore.get()?.email !== session.email)
    throw new ApiError('La sesión cambió. Volvé a ingresar.', 401);
  if (!response.ok) throw new ApiError(await message(response), response.status);
  return response;
}

export async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const response = await fetchResponse(path, init, auth);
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
  termsAccepted: boolean; termsVersion: string; whatsAppAccepted: boolean; origin: PrivacyOrigin;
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
  controller: () => request<ControllerDetails>('/api/configuracion/privacidad'),
  saveController: (body: ControllerDetails) =>
    request<ControllerDetails>('/api/configuracion/privacidad', { method: 'PUT', body: JSON.stringify(body) }),
  privacyCenter: () => request<PrivacyCenter>('/api/cuenta/privacidad'),
  withdrawWhatsApp: () => request<PrivacyCenter>('/api/cuenta/privacidad/retirar-whatsapp', { method: 'POST', body: JSON.stringify({ origin: PrivacyOrigin.Mobile }) }),
  privacyRequest: (body: NewPrivacyRequest) => request<void>('/api/cuenta/privacidad/solicitudes', { method: 'POST', body: JSON.stringify(body) }),
  privacyEdition: (version: string) => request<PrivacyNotice>('/api/cuenta/privacidad/versiones/' + encodeURIComponent(version)),
  privacyDesk: () => request<PrivacyDeskDto>('/api/cuenta/privacidad/gestion'),
  deskEdition: (version: string) => request<PrivacyNotice>('/api/cuenta/privacidad/gestion/versiones/' + encodeURIComponent(version)),
  deskRequest: (body: NewPrivacyRequest) => request<void>('/api/cuenta/privacidad/gestion/solicitudes', { method: 'POST', body: JSON.stringify(body) }),
  reviewPrivacyRequest: (body: ReviewPrivacyRequest) => request<void>('/api/cuenta/privacidad/gestion/resolver', { method: 'POST', body: JSON.stringify(body) }),
  reviewRetention: (body: ReviewRetention) => request<void>('/api/cuenta/privacidad/gestion/conservacion', { method: 'POST', body: JSON.stringify(body) }),
  acceptPrivacy: (privacyVersion: string, termsVersion: string) =>
    request<PrivacyCenter>('/api/cuenta/privacidad/aceptar', { method: 'POST', body: JSON.stringify({ privacyVersion, termsVersion, termsAccepted: true, origin: PrivacyOrigin.Mobile }) }),
  accesses: () => request<ClinicalAccess[]>('/api/historia/accesos'),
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
  profile: () => request<Profile>('/api/cuenta/perfil'),
  updateProfile: (body: { origin?: PrivacyOrigin; photo?: string; whatsAppAccepted?: boolean; privacyVersion?: string; firstName: string; lastName: string; phone: string }) =>
    request<Profile>('/api/cuenta/perfil', { method: 'PUT', body: JSON.stringify(body) }),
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
  pendingRequests: () => request<BookingRequest[]>('/api/solicitudes'),
  approve: (id: string) => request<Appointment>(`/api/solicitudes/${id}/aprobar`, { method: 'POST' }),
  reject: (id: string, reason: string) =>
    request<BookingRequest>(`/api/solicitudes/${id}/rechazar`, { method: 'POST', body: JSON.stringify({ reason }) }),
  requestSlots: (id: string, date: string) => request<Slot[]>(`/api/solicitudes/${id}/horarios?date=${date}`),
  moveRequest: (id: string, start: string) =>
    request<BookingRequest>(`/api/solicitudes/${id}/reprogramar`, { method: 'POST', body: JSON.stringify({ start }) }),
  deskBook: (body: Pick<Slot, 'professionalId' | 'locationId' | 'appointmentTypeId' | 'start'> & {
    firstName: string; lastName: string; documentNumber: string; phone: string;
    patientInformed: boolean; insurerId: string | null; memberNumber: string | null;
  }) => request<Appointment>('/api/turnos/mostrador', { method: 'POST', body: JSON.stringify(body) }),
  myRequests: () => request<BookingRequest[]>('/api/solicitudes/mias'),
  book: (body: { patientId?: string | null; professionalId: string; locationId: string; appointmentTypeId: string; start: string; visitReason?: string | null }) =>
    request<Appointment>('/api/turnos', { method: 'POST', body: JSON.stringify(body) }),
  day: (date: string, professionalId?: string) => request<Appointment[]>(`/api/turnos${query({ date, professionalId })}`),
  mine: () => request<Appointment[]>('/api/turnos/mios'),
  cancel: (id: string) => request<Appointment>(`/api/turnos/${id}/cancelar`, { method: 'POST' }),
  changes: (id: string) => request<AppointmentChange[]>(`/api/turnos/${id}/cambios`),
  noShow: (id: string) => request<Appointment>(`/api/turnos/${id}/ausente`, { method: 'POST' }),
  coverage: (id: string, accepted: boolean) =>
    request<Appointment>(`/api/turnos/${id}/cobertura`, { method: 'POST', body: JSON.stringify({ accepted }) }),
  checkIn: (id: string) => request<Appointment>(`/api/turnos/${id}/admitir`, { method: 'POST' }),
  reschedule: (id: string, start: string) => request<Appointment>(`/api/turnos/${id}/reprogramar`, { method: 'POST', body: JSON.stringify({ start }) }),
  waitlist: () => request<WaitlistEntry[]>('/api/lista-espera'),
  joinWaitlist: (body: { patientId?: string | null; professionalId?: string | null; locationId: string; specialtyId: string; notes?: string | null }) =>
    request<WaitlistEntry>('/api/lista-espera', { method: 'POST', body: JSON.stringify(body) }),
  assignWaitlist: (id: string, start: string, appointmentTypeId: string) =>
    request<Appointment>(`/api/lista-espera/${id}/asignar`, { method: 'POST', body: JSON.stringify({ start, appointmentTypeId }) }),
  diagnoses: (q: string) => request<Diagnosis[]>(`/api/diagnosticos${query({ q })}`),
  signature: () => request<SignatureStamp>('/api/historia/mi-firma'),
  saveSignature: (contentBase64: string, password: string) => request<SignatureStamp>('/api/historia/mi-firma', {
    method: 'PUT', body: JSON.stringify({ contentBase64, password }),
  }),
  removeSignature: () => request<SignatureStamp>('/api/historia/mi-firma', { method: 'DELETE' }),
  pendingEncounters: () => request<Encounter[]>('/api/encuentros/pendientes'),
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
  correctIdentity: (patientId: string, body: { originalDocument: string; originalBirthDate: string; documentNumber: string; birthDate: string; identityVerified: boolean }) =>
    request<MedicalRecord>(`/api/historias-medicas/${patientId}/identidad`, { method: 'PUT', body: JSON.stringify(body) }),
  saveRecord: (patientId: string, body: Omit<MedicalRecord, 'patientId' | 'email'>) =>
    request<MedicalRecord>(`/api/historias-medicas/${patientId}`, { method: 'PUT', body: JSON.stringify(body) }),
  rooms: () => request<Room[]>('/api/consultorios'),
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

// Use the clinic's calendar even when the device is abroad.
export const clinicZone = process.env.EXPO_PUBLIC_CLINIC_TIME_ZONE ?? 'America/Argentina/Buenos_Aires';
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: clinicZone, year: 'numeric', month: '2-digit', day: '2-digit' });

export function todayIso(date = new Date()) {
  const parts = dateFormat.formatToParts(date);
  return ['year', 'month', 'day'].map(key => parts.find(p => p.type === key)?.value).join('-');
}

export function hora(iso: string) {
  return new Date(iso).toLocaleTimeString('es-AR', { timeZone: clinicZone, hour12: false, hour: '2-digit', minute: '2-digit' });
}

export function fechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString('es-AR', { timeZone: clinicZone, day: 'numeric', month: 'short' });
}

export function diaLargo(date = new Date()) {
  return new Intl.DateTimeFormat('es-AR', { timeZone: clinicZone, weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}
