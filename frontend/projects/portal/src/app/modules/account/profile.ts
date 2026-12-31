import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PrivacyOrigin, ClinicService, PrivacyNoticeDto, AuthService, RegistrationCodeDto, PatientProfileDto, TenantRole, clinicaSession, errorMessage } from 'sdk';
import { AuthLabel, ToastService, UiAvatar, UiIcon, UiButton, UiField, UiConsent, UiPhoneField, UiSkeleton, formatPhone } from 'ui';
import { OwnProfile } from './own-profile';
import { firstValueFrom } from 'rxjs';

@Component({
  imports: [FormsModule, UiAvatar, UiIcon, UiButton, UiField, UiConsent, UiPhoneField, UiSkeleton],
  templateUrl: './profile.html',
})
export class ProfilePage {
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastService);
  readonly profile = inject(OwnProfile);
  readonly patient = clinicaSession.role() === TenantRole.Patient;
  readonly photo = signal<string | null>(null);
  readonly processing = signal(false);
  readonly ready = signal(false);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  firstName = '';
  lastName = '';
  documentNumber = '';
  phone = '';
  verifiedEmail = '';
  readonly label = AuthLabel;
  email = '';
  currentPassword = '';
  code = '';
  readonly emailChallenge = signal<RegistrationCodeDto | null>(null);
  readonly emailError = signal('');
  private originalPermission = false;
  private originalPhone = '';
  readonly whatsApp = signal(false);

  readonly notice = signal<PrivacyNoticeDto | null>(null);

  constructor() {
    if (this.patient) inject(ClinicService).privacyNotice().subscribe({ next: (notice) => this.notice.set(notice) });
    void this.load();
  }

  async choosePhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.processing() || this.saving()) return;
    this.error.set('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      this.error.set('Elegí un JPG, PNG o WebP de hasta 10 MB.');
      return;
    }

    this.processing.set(true);
    try {
      const image = await createImageBitmap(file);
      try {
        const side = Math.min(image.width, image.height);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, 256, 256);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
        this.photo.set(canvas.toDataURL('image/jpeg', 0.88).split(',')[1]);
      } finally {
        image.close();
      }
    } catch {
      this.error.set('No pudimos abrir la foto. Probá con otra imagen.');
    } finally {
      this.processing.set(false);
    }
  }

  async save() {
    if (this.saving() || this.processing()) return;
    const phone = formatPhone(this.phone);
    if (phone === null && (this.patient || this.phone.trim())) {
      this.error.set(this.phone.trim() ? 'El teléfono no es válido.' : 'El teléfono de contacto es obligatorio.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const profile = await firstValueFrom(this.auth.updateProfile({
        firstName: this.firstName.trim(),
        lastName: this.lastName.trim(),
        phone: phone ?? '',
        whatsAppAccepted: this.patient && this.notice()?.whatsAppReady &&
          (this.whatsApp() !== this.originalPermission || phone !== this.originalPhone) ? this.whatsApp() : undefined,
        privacyVersion: this.notice()?.version, origin: PrivacyOrigin.Web,
        photo: this.photo() === this.profile.photo() ? undefined : this.photo() ?? '',
      }));
      this.profile.photo.set(profile.photo ?? null);
      this.apply(profile);
      clinicaSession.name.set(`${profile.firstName} ${profile.lastName}`.trim());
      this.toasts.success('Perfil actualizado', 'Guardamos tus datos.');
    } catch (reason) {
      this.error.set(errorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  async verifyEmail() {
    const privacyVersion = this.notice()?.version;
    if (!privacyVersion || this.saving()) return;
    const email = this.email.trim();
    const challengeId = this.emailChallenge()?.challengeId;
    this.saving.set(true);
    this.emailError.set('');
    try {
      if (challengeId) {
        await firstValueFrom(this.auth.confirmEmail({ email, challengeId, code: this.code, privacyVersion }));
        this.verifiedEmail = email.toLowerCase();
        this.code = '';
        this.emailChallenge.set(null);
        this.toasts.success('Correo verificado', 'Ya podés usarlo para recuperar tu contraseña.');
      } else {
        const password = this.currentPassword;
        this.currentPassword = '';
        this.emailChallenge.set(await firstValueFrom(this.auth.addEmail({ email, password, privacyVersion })));
      }
    } catch (error) {
      this.emailError.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.apply(await this.profile.load());
      this.ready.set(true);
    } catch (reason) {
      this.error.set(errorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private apply(profile: PatientProfileDto) {
    this.photo.set(profile.photo ?? null);
    this.firstName = profile.firstName;
    this.lastName = profile.lastName;
    this.documentNumber = profile.documentNumber;
    this.verifiedEmail = profile.verifiedEmail ?? '';
    this.whatsApp.set(profile.whatsAppAccepted ?? false);
    this.phone = formatPhone(profile.phone) ?? profile.phone;
    this.originalPermission = this.whatsApp();
    this.originalPhone = this.phone;
  }
}
