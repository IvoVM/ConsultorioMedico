export enum AuthFrom {
  Solicitud = 'solicitud',
}

// Use navigation info only. Query parameters and history state persist personal data.
export interface AuthDraft {
  documentNumber: string;
  from?: AuthFrom;
  firstName?: string;
  lastName?: string;
  phone?: string;
}
