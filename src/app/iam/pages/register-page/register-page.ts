import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {NonNullableFormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {Router, RouterLink} from '@angular/router';
import {AuthService} from '../../../core/auth/auth.service';
import {NotificationService} from '../../../core/notifications/notification.service';
import {PASSWORD_PATTERN, PHONE_PATTERN} from '../../../shared/validation/patterns';
import {BrandLogo} from '../../../shared/components/brand-logo/brand-logo';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';

/** Passenger self-registration (US-31). */
@Component({
  selector: 'app-register-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    BrandLogo,
    ButtonVariantDirective,
  ],
  templateUrl: './register-page.html',
  styleUrl: '../auth-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  protected readonly form = inject(NonNullableFormBuilder).group({
    fullName: ['', [Validators.required, Validators.pattern(/\S/)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(PHONE_PATTERN)]],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(72),
        Validators.pattern(PASSWORD_PATTERN),
      ],
    ],
  });
  protected readonly loading = signal(false);
  protected readonly hidePassword = signal(true);

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const value = this.form.getRawValue();
    this.auth
      .register({
        fullName: value.fullName.trim(),
        email: value.email.trim(),
        phone: value.phone.trim(),
        password: value.password,
      })
      .subscribe({
        next: result => {
          this.loading.set(false);
          if (result.kind === 'challenge') {
            // The account is active once the email code is confirmed on /verify.
            void this.router.navigateByUrl('/verify');
            return;
          }
          this.notifications.success('¡Bienvenido a ShareWay! Tu cuenta fue creada.');
          void this.router.navigateByUrl(this.auth.homeUrl(result.user.role));
        },
        error: () => this.loading.set(false),
      });
  }
}
