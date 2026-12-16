export interface UpdatePatientProfileCommand {
  firstName: string;
  lastName: string;
  phone: string;
  photo?: string | null;
}
