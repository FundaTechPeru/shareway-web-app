import {HttpErrorResponse} from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MatButtonModule} from '@angular/material/button';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {Router} from '@angular/router';
import {interval} from 'rxjs';
import {ActiveChallenge, AuthService} from '../../../core/auth/auth.service';
import {errorCode, errorNumber} from '../../../core/http/error-codes';
import {NotificationService} from '../../../core/notifications/notification.service';
import {BrandLogo} from '../../../shared/components/brand-logo/brand-logo';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {NoticeBanner} from '../../../shared/components/notice-banner/notice-banner';

export const CODE_LENGTH = 6;

/** Wait used when the backend says RESEND_COOLDOWN without saying how long. */
const DEFAULT_COOLDOWN_SECONDS = 60;

export const ADMIN_MESSAGE =
  'Esta aplicación es para pasajeros y conductores. Como administrador, ingresa desde el panel de administración.';

type Failure = 'CHALLENGE_LOCKED' | 'CHALLENGE_UNAVAILABLE';

const FAILURES: Record<Failure, {heading: string; message: string}> = {
  CHALLENGE_LOCKED: {
    heading: 'Código bloqueado',
    message:
      'Superaste los intentos permitidos. Por tu seguridad, vuelve a iniciar sesión para recibir un código nuevo.',
  },
  CHALLENGE_UNAVAILABLE: {
    heading: 'El código ya no es válido',
    message: 'Este código venció o ya se usó. Vuelve a iniciar sesión para recibir uno nuevo.',
  },
};

/** "4:32" from 272 seconds. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Keeps only digits, up to six (also when a whole code is pasted). */
export function sanitizeCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

export function invalidCodeMessage(remaining: number | null): string {
  if (remaining === null) {
    return 'El código es incorrecto. Revísalo e inténtalo otra vez.';
  }
  return remaining === 1
    ? 'El código es incorrecto. Te queda 1 intento.'
    : `El código es incorrecto. Te quedan ${remaining} intentos.`;
}

/** Seconds to wait from a RESEND_COOLDOWN error (body or Retry-After header). */
function cooldownSeconds(error: unknown): number {
  const fromBody = errorNumber(
    error,
    'resendAvailableIn',
    'retryAfter',
    'retryAfterSeconds',
    'secondsRemaining',
  );
  if (fromBody !== null) {
    return fromBody;
  }
  const header =
    error instanceof HttpErrorResponse ? Number(error.headers.get('Retry-After')) : NaN;
  return Number.isFinite(header) && header > 0 ? header : DEFAULT_COOLDOWN_SECONDS;
}

/**
 * /verify: the 6-digit code sent by email, used to confirm the email after
 * registering ("Confirma tu correo") and as the second step of the login
 * ("Verifica que eres tú").
 */
@Component({
  selector: 'app-verify-page',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    BrandLogo,
    ButtonVariantDirective,
    EmptyState,
    NoticeBanner,
  ],
  templateUrl: './verify-page.html',
  styleUrls: ['../auth-page.scss', './verify-page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  /** Where to go after verifying (set by the login page). */
  readonly returnUrl = input<string>();

  protected readonly codeLength = CODE_LENGTH;
  /** Keeps the last challenge on screen while navigating away after success. */
  protected readonly challenge = linkedSignal<ActiveChallenge | null, ActiveChallenge | null>({
    source: this.auth.challenge,
    computation: (current, previous) => current ?? previous?.value ?? null,
  });
  protected readonly isEmailVerification = computed(
    () => this.challenge()?.purpose === 'EMAIL_VERIFICATION',
  );

  protected readonly now = signal(Date.now());
  protected readonly code = signal('');
  protected readonly verifying = signal(false);
  protected readonly resending = signal(false);
  protected readonly errorText = signal<string | null>(null);
  /** The backend said CODE_EXPIRED before the local clock got there. */
  private readonly expiredByServer = signal(false);
  protected readonly failure = signal<Failure | null>(null);

  protected readonly secondsLeft = computed(() =>
    Math.max(0, Math.ceil(((this.challenge()?.expiresAt ?? 0) - this.now()) / 1000)),
  );
  protected readonly expired = computed(() => this.expiredByServer() || this.secondsLeft() === 0);
  protected readonly resendIn = computed(() =>
    Math.max(0, Math.ceil(((this.challenge()?.resendAvailableAt ?? 0) - this.now()) / 1000)),
  );
  protected readonly resendsExhausted = computed(() => this.challenge()?.remainingResends === 0);
  protected readonly canResend = computed(
    () => !this.resending() && !this.resendsExhausted() && this.resendIn() === 0,
  );
  protected readonly failureView = computed(() => {
    const failure = this.failure();
    return failure ? FAILURES[failure] : null;
  });
  protected readonly clock = formatClock;

  constructor() {
    interval(1000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.now.set(Date.now()));
  }

  protected onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = sanitizeCode(input.value);
    input.value = value;
    if (value === this.code()) {
      return;
    }
    this.code.set(value);
    this.errorText.set(null);
    if (value.length === CODE_LENGTH) {
      this.verify();
    }
  }

  protected verify(): void {
    const code = this.code();
    if (this.verifying() || this.failure()) {
      return;
    }
    if (code.length !== CODE_LENGTH) {
      this.errorText.set('Ingresa los 6 dígitos del código.');
      return;
    }
    const emailVerification = this.isEmailVerification();
    this.verifying.set(true);
    this.errorText.set(null);
    this.auth.verifyCode(code).subscribe({
      next: user => {
        this.verifying.set(false);
        if (user.role === 'ADMIN') {
          this.auth.logout({message: ADMIN_MESSAGE});
          return;
        }
        if (emailVerification) {
          this.notifications.success('¡Listo! Tu correo fue confirmado. Bienvenido a ShareWay.');
        }
        void this.router.navigateByUrl(this.auth.landingUrl(user.role, this.returnUrl()));
      },
      error: (error: unknown) => {
        this.verifying.set(false);
        this.onVerifyError(error);
      },
    });
  }

  protected resend(): void {
    if (!this.canResend()) {
      return;
    }
    this.resending.set(true);
    this.errorText.set(null);
    this.auth.resendCode().subscribe({
      next: () => {
        this.resending.set(false);
        this.expiredByServer.set(false);
        this.clearCode();
        this.notifications.success('Te enviamos un código nuevo.');
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.onResendError(error);
      },
    });
  }

  /** "Usar otra cuenta" and "Volver a iniciar sesión". */
  protected backToLogin(): void {
    this.auth.logout();
  }

  private onVerifyError(error: unknown): void {
    const code = errorCode(error);
    switch (code) {
      case 'INVALID_CODE': {
        const remaining = errorNumber(error, 'remainingAttempts');
        if (remaining === 0) {
          this.failure.set('CHALLENGE_LOCKED');
          return;
        }
        this.errorText.set(invalidCodeMessage(remaining));
        this.clearCode();
        return;
      }
      case 'CODE_EXPIRED':
        this.expiredByServer.set(true);
        this.errorText.set('El código venció. Pide uno nuevo con "Reenviar código".');
        return;
      case 'CHALLENGE_LOCKED':
      case 'CHALLENGE_UNAVAILABLE':
        this.failure.set(code);
        return;
      default:
        // Network and server errors are shown by the error interceptor.
        return;
    }
  }

  private onResendError(error: unknown): void {
    const code = errorCode(error);
    switch (code) {
      case 'RESEND_COOLDOWN': {
        const seconds = cooldownSeconds(error);
        this.auth.delayResend(seconds);
        this.now.set(Date.now());
        this.errorText.set(`Espera ${formatClock(seconds)} para pedir otro código.`);
        return;
      }
      case 'RESEND_LIMIT_REACHED':
        this.auth.markResendsExhausted();
        return;
      case 'EMAIL_DELIVERY_FAILED':
        this.errorText.set('No pudimos enviar el correo. Intenta más tarde.');
        return;
      case 'CHALLENGE_LOCKED':
      case 'CHALLENGE_UNAVAILABLE':
        this.failure.set(code);
        return;
      default:
        return;
    }
  }

  private clearCode(): void {
    this.code.set('');
    const input = this.codeInput()?.nativeElement;
    if (input) {
      input.value = '';
      input.focus();
    }
  }
}
