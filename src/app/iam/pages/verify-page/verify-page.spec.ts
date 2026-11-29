import {HttpErrorResponse, HttpHeaders} from '@angular/common/http';
import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Router, provideRouter} from '@angular/router';
import {Observable, Subject, of, throwError} from 'rxjs';
import {ActiveChallenge, AuthService} from '../../../core/auth/auth.service';
import {AuthUser} from '../../../core/auth/jwt';
import {NotificationService} from '../../../core/notifications/notification.service';
import {Role, VerificationPurpose} from '../../model/auth.model';
import {
  ADMIN_MESSAGE,
  VerifyPage,
  formatClock,
  invalidCodeMessage,
  sanitizeCode,
} from './verify-page';

describe('VerifyPage', () => {
  const START = new Date('2026-11-29T10:00:00Z').getTime();
  let fixture: ComponentFixture<VerifyPage>;
  let challenge: ReturnType<typeof signal<ActiveChallenge | null>>;
  let auth: {
    challenge: typeof challenge;
    verifyCode: ReturnType<typeof vi.fn<(code: string) => Observable<AuthUser>>>;
    resendCode: ReturnType<typeof vi.fn>;
    delayResend: ReturnType<typeof vi.fn>;
    markResendsExhausted: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    landingUrl: (role: Role, returnUrl?: string) => string;
  };
  let notifications: {success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>};
  let navigate: ReturnType<typeof vi.spyOn>;

  const user = (role: Role): AuthUser => ({id: 'u1', email: 'ana@b.pe', role, expiresAt: null});

  function pending(purpose: VerificationPurpose, overrides: Partial<ActiveChallenge> = {}) {
    return {
      purpose,
      challengeId: 'c1',
      maskedEmail: 'a***@gmail.com',
      expiresIn: 300,
      resendAvailableIn: 45,
      expiresAt: START + 300_000,
      resendAvailableAt: START + 45_000,
      remainingResends: null,
      ...overrides,
    };
  }

  function codeError(status: number, body: object, headers?: HttpHeaders) {
    return throwError(() => new HttpErrorResponse({status, error: body, headers}));
  }

  function create(purpose: VerificationPurpose = 'LOGIN_2FA', overrides = {}): void {
    challenge = signal<ActiveChallenge | null>(pending(purpose, overrides));
    auth = {
      challenge,
      verifyCode: vi.fn(() => of(user('PASSENGER'))),
      resendCode: vi.fn(() => {
        challenge.update(c => c && {...c, expiresAt: Date.now() + 300_000});
        return of({expiresIn: 300, resendAvailableIn: 60});
      }),
      delayResend: vi.fn((seconds: number) =>
        challenge.update(c => c && {...c, resendAvailableAt: Date.now() + seconds * 1000}),
      ),
      markResendsExhausted: vi.fn(() => challenge.update(c => c && {...c, remainingResends: 0})),
      logout: vi.fn(),
      landingUrl: (role, returnUrl) =>
        returnUrl ?? (role === 'DRIVER' ? '/driver/home' : '/passenger/home'),
    };
    notifications = {success: vi.fn(), error: vi.fn()};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {provide: AuthService, useValue: auth},
        {provide: NotificationService, useValue: notifications},
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(VerifyPage);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers({now: START, toFake: ['Date', 'setInterval', 'clearInterval']});
  });

  afterEach(() => vi.useRealTimers());

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => (el().textContent ?? '').replace(/\s+/g, ' ');
  const codeInput = () => el().querySelector<HTMLInputElement>('#verify-code')!;
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find(b =>
      b.textContent?.includes(label),
    )!;

  function typeCode(value: string): void {
    const input = codeInput();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function tick(ms: number): void {
    vi.advanceTimersByTime(ms);
    fixture.detectChanges();
  }

  describe('helpers', () => {
    it('formats the countdown as m:ss', () => {
      expect(formatClock(272)).toBe('4:32');
      expect(formatClock(45)).toBe('0:45');
      expect(formatClock(-3)).toBe('0:00');
    });

    it('keeps up to six digits', () => {
      expect(sanitizeCode(' 12-34 56 ')).toBe('123456');
      expect(sanitizeCode('1234567')).toBe('123456');
      expect(sanitizeCode('abc')).toBe('');
    });

    it('words the attempts left', () => {
      expect(invalidCodeMessage(3)).toContain('Te quedan 3 intentos.');
      expect(invalidCodeMessage(1)).toContain('Te queda 1 intento.');
      expect(invalidCodeMessage(null)).toContain('Revísalo');
    });
  });

  it('asks to confirm the email after registering', () => {
    create('EMAIL_VERIFICATION');
    expect(text()).toContain('Confirma tu correo');
    expect(text()).toContain('Te enviamos un código de 6 dígitos a a***@gmail.com');
  });

  it('asks for the login code with a one-time-code numeric field', () => {
    create('LOGIN_2FA');
    expect(text()).toContain('Verifica que eres tú');
    expect(codeInput().getAttribute('inputmode')).toBe('numeric');
    expect(codeInput().getAttribute('autocomplete')).toBe('one-time-code');
  });

  it('sends a pasted code by itself once it has six digits', () => {
    create();
    typeCode('123');
    expect(auth.verifyCode).not.toHaveBeenCalled();
    typeCode('12 34 56');
    expect(codeInput().value).toBe('123456');
    expect(auth.verifyCode).toHaveBeenCalledExactlyOnceWith('123456');
    expect(navigate).toHaveBeenCalledWith('/passenger/home');
  });

  it('confirms the email and goes to the returnUrl', () => {
    create('EMAIL_VERIFICATION');
    fixture.componentRef.setInput('returnUrl', '/passenger/payments');
    typeCode('123456');
    expect(notifications.success).toHaveBeenCalledWith(
      '¡Listo! Tu correo fue confirmado. Bienvenido a ShareWay.',
    );
    expect(navigate).toHaveBeenCalledWith('/passenger/payments');
  });

  it('ends an admin session with a message', () => {
    create();
    auth.verifyCode.mockReturnValue(of(user('ADMIN')));
    typeCode('123456');
    expect(auth.logout).toHaveBeenCalledWith({message: ADMIN_MESSAGE});
    expect(navigate).not.toHaveBeenCalled();
  });

  it('disables the field while the code is checked', () => {
    create();
    const pendingVerify = new Subject<AuthUser>();
    auth.verifyCode.mockReturnValue(pendingVerify);
    typeCode('123456');
    expect(codeInput().disabled).toBe(true);
    pendingVerify.next(user('DRIVER'));
    pendingVerify.complete();
    expect(navigate).toHaveBeenCalledWith('/driver/home');
  });

  it('counts down the time left in the amber banner', () => {
    create();
    expect(text()).toContain('El código vence en 5:00');
    tick(28_000);
    expect(text()).toContain('El código vence en 4:32');
    tick(272_000);
    expect(text()).toContain('El código venció');
  });

  it('waits for the resend cooldown and then sends a new code', () => {
    create();
    expect(button('Reenviar en 0:45').disabled).toBe(true);
    tick(15_000);
    expect(text()).toContain('Reenviar en 0:30');
    tick(30_000);
    const resend = button('Reenviar código');
    expect(resend.disabled).toBe(false);
    resend.click();
    fixture.detectChanges();
    expect(auth.resendCode).toHaveBeenCalledTimes(1);
    expect(notifications.success).toHaveBeenCalledWith('Te enviamos un código nuevo.');
  });

  it('shows the attempts left for a wrong code and clears the field', () => {
    create();
    auth.verifyCode.mockReturnValue(codeError(401, {code: 'INVALID_CODE', remainingAttempts: 3}));
    typeCode('000000');
    expect(text()).toContain('El código es incorrecto. Te quedan 3 intentos.');
    expect(codeInput().value).toBe('');
    expect(codeInput().getAttribute('aria-invalid')).toBe('true');
  });

  it('locks the page when no attempts are left', () => {
    create();
    auth.verifyCode.mockReturnValue(codeError(401, {code: 'INVALID_CODE', remainingAttempts: 0}));
    typeCode('000000');
    expect(text()).toContain('Código bloqueado');
  });

  it('offers a new code when it expired', () => {
    create();
    tick(46_000);
    auth.verifyCode.mockReturnValue(codeError(410, {code: 'CODE_EXPIRED'}));
    typeCode('123456');
    expect(text()).toContain('El código venció');
    expect(button('Reenviar código').disabled).toBe(false);
  });

  it.each([
    ['CHALLENGE_LOCKED', 'Código bloqueado'],
    ['CHALLENGE_UNAVAILABLE', 'El código ya no es válido'],
  ])('shows the %s error state with a way back to login', (code, heading) => {
    create();
    auth.verifyCode.mockReturnValue(codeError(410, {code}));
    typeCode('123456');
    expect(text()).toContain(heading);
    expect(el().querySelector('#verify-code')).toBeNull();
    button('Volver a iniciar sesión').click();
    expect(auth.logout).toHaveBeenCalled();
  });

  it('waits the time the backend asks for on RESEND_COOLDOWN', () => {
    create('LOGIN_2FA', {resendAvailableAt: START});
    auth.resendCode.mockReturnValue(codeError(429, {code: 'RESEND_COOLDOWN', retryAfter: 20}));
    button('Reenviar código').click();
    fixture.detectChanges();
    expect(auth.delayResend).toHaveBeenCalledWith(20);
    expect(text()).toContain('Reenviar en 0:20');
  });

  it('reads the cooldown from the Retry-After header too', () => {
    create('LOGIN_2FA', {resendAvailableAt: START});
    auth.resendCode.mockReturnValue(
      codeError(429, {code: 'RESEND_COOLDOWN'}, new HttpHeaders({'Retry-After': '15'})),
    );
    button('Reenviar código').click();
    expect(auth.delayResend).toHaveBeenCalledWith(15);
  });

  it('stops offering resends when the limit is reached', () => {
    create('LOGIN_2FA', {resendAvailableAt: START});
    auth.resendCode.mockReturnValue(codeError(429, {code: 'RESEND_LIMIT_REACHED'}));
    button('Reenviar código').click();
    fixture.detectChanges();
    expect(text()).toContain('Ya no puedes pedir más códigos');
    expect(button('Reenviar')).toBeUndefined();
  });

  it('says when the email could not be sent', () => {
    create('LOGIN_2FA', {resendAvailableAt: START});
    auth.resendCode.mockReturnValue(codeError(502, {code: 'EMAIL_DELIVERY_FAILED'}));
    button('Reenviar código').click();
    fixture.detectChanges();
    expect(text()).toContain('No pudimos enviar el correo. Intenta más tarde.');
  });

  it('lets the user switch accounts', () => {
    create();
    button('Usar otra cuenta').click();
    expect(auth.logout).toHaveBeenCalledWith();
  });
});
