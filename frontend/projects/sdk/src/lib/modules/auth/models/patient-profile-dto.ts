export interface PatientProfileDto {
  firstName: string;
  lastName: string;
  documentNumber: string;
  phone: string;
  photo?: string | null;
}
