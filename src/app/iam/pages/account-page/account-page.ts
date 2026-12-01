import {HttpErrorResponse} from '@angular/common/http';
import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {Router} from '@angular/router';
import {AuthService} from '../../../core/auth/auth.service';
import {CurrentProfile} from '../../../core/auth/current-profile';
import {errorCode} from '../../../core/http/error-codes';
import {NotificationService} from '../../../core/notifications/notification.service';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {PASSWORD_PATTERN, PHONE_PATTERN} from '../../../shared/validation/patterns';
import {
  ACCOUNT_ACTION_UNAVAILABLE_MESSAGE,
  DeleteAccountDialog,
} from '../../components/delete-account-dialog/delete-account-dialog';
import {UpdateProfileRequest, UserResponse} from '../../model/auth.model';
import {ACCOUNT_UNAVAILABLE_STATUSES, UsersApiService} from '../../services/users-api.service';

export const ACCOUNT_DELETED_MESSAGE = 'Tu cuenta fue eliminada.';

/** The new password and its confirmation must be equal. */
export function passwordsMatchValidator(control: AbstractControl): ValidationErrors | null {
  const {newPassword, confirmPassword} = control.value as {
    newPassword: string;
    confirmPassword: string;
  };
  return newPassword && confirmPassword && newPassword !== confirmPassword
    ? {mismatch: true}
    : null;
}

function isUnavailable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && ACCOUNT_UNAVAILABLE_STATUSES.includes(error.status);
}

/**
 * "Mi cuenta" for passengers and drivers (US-36): edit name and phone (the
 * email is read only), change the password and delete the account. A wrong
 * current password comes as a 422 and is shown on its field; the session
 * stays open.
 */
@Component({
  selector: 'app-account-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    ButtonVariantDirective,
    Card,
    EmptyState,
  ],
  templateUrl: './account-page.html',
  styleUrl: './account-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPage implements OnInit {
  private readonly api = inject(UsersApiService);
  private readonly auth = inject(AuthService);
  private readonly currentProfile = inject(CurrentProfile);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly profile = this.currentProfile.profile;
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly savingProfile = signal(false);
  protected readonly savingPassword = signal(false);

  protected readonly profileForm = this.fb.group({
    fullName: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
    phone: ['', [Validators.required, Validators.pattern(PHONE_PATTERN)]],
  });

  protected readonly passwordForm = this.fb.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
      confirmPassword: ['', Validators.required],
    },
    {validators: passwordsMatchValidator},
  );

  ngOnInit(): void {
    const known = this.profile();
    if (known) {
      this.fillProfile(known);
      this.loading.set(false);
    }
    this.load();
  }

  protected load(): void {
    this.loadFailed.set(false);
    if (this.profile() === null) {
      this.loading.set(true);
    }
    this.currentProfile.load().subscribe({
      next: user => {
        // Do not overwrite what the user is already typing.
        if (this.profileForm.pristine) {
          this.fillProfile(user);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(this.profile() === null);
      },
    });
  }

  protected saveProfile(): void {
    const current = this.profile();
    if (!current || this.profileForm.invalid || this.savingProfile()) {
      this.profileForm.markAllAsTouched();
      return;
    }
    const fullName = this.profileForm.controls.fullName.value.trim();
    const phone = this.profileForm.controls.phone.value.trim();
    const request: UpdateProfileRequest = {};
    if (fullName !== current.fullName) {
      request.fullName = fullName;
    }
    if (phone !== current.phone) {
      request.phone = phone;
    }
    if (Object.keys(request).length === 0) {
      this.fillProfile(current);
      return;
    }
    this.savingProfile.set(true);
    this.api.updateMe(request).subscribe({
      next: user => {
        this.currentProfile.set(user);
        this.fillProfile(user);
        this.savingProfile.set(false);
        this.notifications.success('Tus datos se actualizaron.');
      },
      error: (error: unknown) => {
        this.savingProfile.set(false);
        if (isUnavailable(error)) {
          this.notifications.error(ACCOUNT_ACTION_UNAVAILABLE_MESSAGE);
        }
      },
    });
  }

  protected discardProfileChanges(): void {
    const current = this.profile();
    if (current) {
      this.fillProfile(current);
    }
  }

  protected changePassword(): void {
    if (this.passwordForm.invalid || this.savingPassword()) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const {currentPassword, newPassword} = this.passwordForm.getRawValue();
    this.savingPassword.set(true);
    this.api.changePassword({currentPassword, newPassword}).subscribe({
      next: () => {
        this.savingPassword.set(false);
        this.passwordForm.reset();
        this.notifications.success('Tu contraseña se actualizó.');
      },
      error: (error: unknown) => {
        this.savingPassword.set(false);
        const controls = this.passwordForm.controls;
        switch (errorCode(error)) {
          case 'INVALID_CURRENT_PASSWORD':
            controls.currentPassword.setErrors({incorrect: true});
            controls.currentPassword.markAsTouched();
            break;
          case 'PASSWORD_UNCHANGED':
            controls.newPassword.setErrors({unchanged: true});
            controls.newPassword.markAsTouched();
            break;
          default:
            if (isUnavailable(error)) {
              this.notifications.error(ACCOUNT_ACTION_UNAVAILABLE_MESSAGE);
            }
        }
      },
    });
  }

  protected openDeleteDialog(): void {
    this.dialog
      .open<DeleteAccountDialog, void, boolean>(DeleteAccountDialog, {
        width: '440px',
        maxWidth: 'calc(100vw - 32px)',
        autoFocus: 'first-tabbable',
      })
      .afterClosed()
      .subscribe(deleted => {
        if (deleted) {
          this.onAccountDeleted();
        }
      });
  }

  /** Ends the session and goes back to the landing page. */
  private onAccountDeleted(): void {
    this.auth.logout({redirect: false});
    this.currentProfile.clear();
    this.notifications.success(ACCOUNT_DELETED_MESSAGE);
    void this.router.navigateByUrl('/');
  }

  private fillProfile(user: UserResponse): void {
    this.profileForm.reset({fullName: user.fullName ?? '', phone: user.phone ?? ''});
  }
}
