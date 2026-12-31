export enum VerificationChannel {
  Email = 'Email',
  Sms = 'Sms',
}

export enum SmsConsentSource {
  Web = 'Web',
  Mobile = 'Mobile',
}

export enum AuthLabel {
  SignIn = 'Iniciar sesión',
  CreatePatient = 'Crear cuenta de paciente',
  Guest = 'Reservar turno sin cuenta',
  GuestNoSms = 'Pedir turno sin cuenta ni código',
  Email = 'Correo electrónico',
  SendEmail = 'Enviar código por correo',
  SendSms = 'Enviar código por SMS',
  Recover = 'Recuperar contraseña',
  RecoveryHint = 'Si el correo está verificado en una cuenta de paciente, recibirás un código válido por 10 minutos.',
  RecoveryDone = 'Contraseña actualizada. Ingresá con tu documento y tu nueva contraseña.',
  AddEmail = 'Agregar correo de recuperación',
  ConfirmEmail = 'Verificar correo',
  RecoveryHelp = 'Si no verificaste un correo, acercate al consultorio con tu documento. Si sos parte del equipo, contactá a administración.',
  SmsOnly = 'Después podés verificar tu correo en Mi perfil para recuperar tu contraseña.',
  RegistrationUnavailable = 'El registro en línea no está disponible. Podés pedir turno sin cuenta o comunicarte con recepción.',
  SmsConsentRequired = 'Autorizá el envío de este código por SMS para seguir.',
}

export enum AuthFrom {
  Solicitud = 'solicitud',
}

export enum BookingRequestStatus {
  Pending = 'Pending',
  Approved = 'Approved',
  Rejected = 'Rejected',
  Rescheduled = 'Rescheduled',
}

export enum AppointmentStatus {
  Booked = 'Booked',
  CheckedIn = 'CheckedIn',
  InProgress = 'InProgress',
  Completed = 'Completed',
  Cancelled = 'Cancelled',
  NoShow = 'NoShow',
  Rescheduled = 'Rescheduled',
}

// Which account to enter with when one document holds both a staff and a patient account.
export enum LoginAccount {
  Staff = 'Staff',
  Patient = 'Patient',
}

export enum InvoiceStatus {
  Pending = 'Pending',
  PartiallyPaid = 'PartiallyPaid',
  Paid = 'Paid',
  Voided = 'Voided',
}

export enum PaymentMethod {
  Cash = 'Cash',
  Transfer = 'Transfer',
  Card = 'Card',
}

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  [InvoiceStatus.Pending]: 'Pendiente',
  [InvoiceStatus.PartiallyPaid]: 'Pago parcial',
  [InvoiceStatus.Paid]: 'Pagado',
  [InvoiceStatus.Voided]: 'Anulado',
};

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  [PaymentMethod.Cash]: 'Efectivo',
  [PaymentMethod.Transfer]: 'Transferencia',
  [PaymentMethod.Card]: 'Tarjeta',
};

export enum ConsentKind {
  PrivacyNotice = 'PrivacyNotice',
  EmergencyContact = 'EmergencyContact',
}

export enum ConsentChannel {
  OnlineRequest = 'OnlineRequest',
  SignUp = 'SignUp',
  FrontDesk = 'FrontDesk',
  Account = 'Account',
}

export enum ClinicalAccessAction {
  View = 'View', Copy = 'Copy', Sign = 'Sign', Amend = 'Amend', Attachment = 'Attachment',
  Emergency = 'Emergency', OpenHistory = 'OpenHistory', EndTreatment = 'EndTreatment',
}
