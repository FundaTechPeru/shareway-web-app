import {HttpErrorResponse} from '@angular/common/http';
import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {NonNullableFormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatDialogModule, MatDialogRef} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {codeMessage, errorCode} from '../../../core/http/error-codes';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {ACCOUNT_UNAVAILABLE_STATUSES, UsersApiService} from '../../services/users-api.service';

export const ACCOUNT_ACTION_UNAVAILABLE_MESSAGE =
  'Esta opción todavía no está disponible. Intenta más tarde.';

/**
 * Asks for the password before deleting the account. It calls the API
 * itself so a wrong password is shown inside the dialog, which stays open;
 * it closes with `true` once the account is deleted.
 */
@Component({
  selector: 'app-delete-account-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    ButtonVariantDirective,
  ],
  templateUrl: './delete-account-dialog.html',
  styleUrl: './delete-account-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteAccountDialog {
  private readonly api = inject(UsersApiService);
  private readonly dialogRef = inject<MatDialogRef<DeleteAccountDialog, boolean>>(MatDialogRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly deleting = signal(false);
  protected readonly errorText = signal<string | null>(null);

  protected readonly form = this.fb.group({
    password: ['', Validators.required],
  });

  protected confirm(): void {
    if (this.form.invalid || this.deleting()) {
      this.form.markAllAsTouched();
      return;
    }
    this.deleting.set(true);
    this.errorText.set(null);
    this.dialogRef.disableClose = true;
    this.api.deleteMe({password: this.form.getRawValue().password}).subscribe({
      next: () => this.dialogRef.close(true),
      error: (error: unknown) => {
        this.deleting.set(false);
        this.dialogRef.disableClose = false;
        this.errorText.set(this.messageFor(error));
      },
    });
  }

  /** Inline text for the errors the dialog handles; others use the snackbar. */
  private messageFor(error: unknown): string | null {
    const code = errorCode(error);
    if (code === 'INVALID_CURRENT_PASSWORD' || code === 'ADMIN_ACCOUNT') {
      return codeMessage(code);
    }
    if (error instanceof HttpErrorResponse && ACCOUNT_UNAVAILABLE_STATUSES.includes(error.status)) {
      return ACCOUNT_ACTION_UNAVAILABLE_MESSAGE;
    }
    return null;
  }
}
