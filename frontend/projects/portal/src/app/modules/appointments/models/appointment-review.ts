import { AppointmentDto, AppointmentStatus } from 'sdk';
import { UiTone } from 'ui';
import { appointmentStatusLabels } from './appointment-status-labels';
import { appointmentStatusTones } from './appointment-status-tones';

// For display and filtering only. An elapsed booking is still open until someone records the outcome.
export enum AppointmentFlag {
  Review = 'review',
}

export const displayLabels = { ...appointmentStatusLabels, [AppointmentFlag.Review]: 'Por revisar' };
export const displayTones = { ...appointmentStatusTones, [AppointmentFlag.Review]: UiTone.Warn };

export function shownStatus(appointment: AppointmentDto, now = Date.now()) {
  const booked = appointment.status === AppointmentStatus.Booked || appointment.status === AppointmentStatus.Rescheduled;
  return booked && Date.parse(appointment.end) <= now ? AppointmentFlag.Review : appointment.status;
}
