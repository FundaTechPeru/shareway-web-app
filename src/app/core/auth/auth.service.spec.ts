import {HttpErrorResponse} from '@angular/common/http';
import {TestBed} from '@angular/core/testing';
import {Router} from '@angular/router';
import {of, throwError} from 'rxjs';
import {fakeJwt, inMinutes} from '../../../testing/fake-jwt';
import {AuthApiService} from '../../iam/services/auth-api.service';
import {NotificationService} from '../notifications/notification.service';
import {AuthResult, AuthService} from './auth.service';
import {TokenStorage} from './token-storage';

describe('AuthService', () => {
  const passengerToken = fakeJwt({
    sub: 'u1',
    email: 'ana@b.pe',
    role: 'PASSENGER',
    exp: inMinutes(60),
  });
  const tokenResponse = {accessToken: passengerToken, tokenType: 'Bearer', expiresIn: 3600};
  const loginChallenge = {
    twoFactorRequired: true,
    purpose: 'LOGIN_2FA',
    challengeId: 'c-login',
    maskedEmail: 'a***@b.pe',
    expiresIn: 300,
    resendAvailableIn: 60,
  };
  const emailChallenge = {
    purpose: 'EMAIL_VERIFICATION',
    challengeId: 'c-email',
    maskedEmail: 'a***@b.pe',
    expiresIn: 600,
    resendAvailableIn: 60,
  };

  let api: {
    login: ReturnType<typeof vi.fn>;
    register: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
    resend: ReturnType<typeof vi.fn>;
  };
  let router: {navigateByUrl: ReturnType<typeof vi.fn>};
  let notifications: {error: ReturnType<typeof vi.fn>};

  function setup(): AuthService {
    TestBed.configureTestingModule({
      providers: [
        {provide: AuthApiService, useValue: api},
        {provide: Router, useValue: router},
        {provide: NotificationService, useValue: notifications},
      ],
    });
    return TestBed.inject(AuthService);
  }

  function httpError(status: number, body: object): HttpErrorResponse {
    return new HttpErrorResponse({status, error: body});
  }

  beforeEach(() => {
    localStorage.clear();
    api = {
      login: vi.fn(() => of(tokenResponse)),
      register: vi.fn(() => of({id: 'u1', email: 'ana@b.pe', ...emailChallenge})),
      verify: vi.fn(() => of(tokenResponse)),
      resend: vi.fn(() => of({expiresIn: 300, resendAvailableIn: 60, remainingResends: 2})),
    };
    router = {navigateByUrl: vi.fn(() => Promise.resolve(true))};
    notifications = {error: vi.fn()};
  });

  afterEach(() => vi.useRealTimers());

  it('starts logged out and without a pending code', () => {
    const auth = setup();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.currentUser()).toBeNull();
    expect(auth.role()).toBeNull();
    expect(auth.challenge()).toBeNull();
  });

  describe('login', () => {
    it('opens the session right away when 2FA is off (200 with a token)', () => {
      const auth = setup();
      let result: AuthResult | undefined;
      auth.login({email: 'ana@b.pe', password: 'secret123'}).subscribe(r => (result = r));

      expect(result?.kind).toBe('token');
      expect(result?.kind === 'token' && result.user.role).toBe('PASSENGER');
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.currentUser()?.email).toBe('ana@b.pe');
      expect(auth.accessToken()).toBe(passengerToken);
      expect(TestBed.inject(TokenStorage).get()).toBe(passengerToken);
    });

    it('keeps a LOGIN_2FA challenge in memory on 202', () => {
      vi.useFakeTimers({now: 1_000_000});
      api.login.mockReturnValue(of(loginChallenge));
      const auth = setup();
      let result: AuthResult | undefined;
      auth.login({email: 'ana@b.pe', password: 'secret123'}).subscribe(r => (result = r));

      expect(result).toEqual({kind: 'challenge', ...loginChallenge});
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.challenge()).toEqual({
        ...loginChallenge,
        expiresAt: 1_000_000 + 300_000,
        resendAvailableAt: 1_000_000 + 60_000,
        remainingResends: null,
      });
      expect(JSON.stringify({...localStorage})).not.toContain('c-login');
    });

    it('turns 403 EMAIL_NOT_VERIFIED into an email verification challenge', () => {
      const {purpose, ...withoutPurpose} = emailChallenge;
      void purpose;
      api.login.mockReturnValue(
        throwError(() => httpError(403, {code: 'EMAIL_NOT_VERIFIED', ...withoutPurpose})),
      );
      const auth = setup();
      let result: AuthResult | undefined;
      auth.login({email: 'ana@b.pe', password: 'secret123'}).subscribe(r => (result = r));

      expect(result?.kind).toBe('challenge');
      expect(auth.challenge()?.purpose).toBe('EMAIL_VERIFICATION');
      expect(auth.challenge()?.challengeId).toBe('c-email');
    });

    it('fails EMAIL_NOT_VERIFIED without challenge data with a Spanish message', () => {
      api.login.mockReturnValue(throwError(() => httpError(403, {code: 'EMAIL_NOT_VERIFIED'})));
      const auth = setup();
      let failed = false;
      auth.login({email: 'a@b.pe', password: 'x'}).subscribe({error: () => (failed = true)});
      expect(failed).toBe(true);
      expect(notifications.error).toHaveBeenCalledWith('Confirma tu correo para ingresar.');
    });

    it('passes other errors through', () => {
      const error = httpError(401, {message: 'Credenciales inválidas'});
      api.login.mockReturnValue(throwError(() => error));
      const auth = setup();
      let caught: unknown;
      auth.login({email: 'a@b.pe', password: 'x'}).subscribe({error: e => (caught = e)});
      expect(caught).toBe(error);
      expect(auth.challenge()).toBeNull();
      expect(notifications.error).not.toHaveBeenCalled();
    });

    it('fails when the token cannot be read', () => {
      api.login.mockReturnValue(of({accessToken: 'garbage', tokenType: 'Bearer', expiresIn: 1}));
      const auth = setup();
      let failed = false;
      auth.login({email: 'a@b.pe', password: 'x'}).subscribe({error: () => (failed = true)});
      expect(failed).toBe(true);
      expect(auth.isAuthenticated()).toBe(false);
    });
  });

  describe('register', () => {
    const request = {email: 'ana@b.pe', password: 'secret123', fullName: 'Ana', phone: '987654321'};

    it('ends in an email verification challenge (201)', () => {
      const auth = setup();
      let result: AuthResult | undefined;
      auth.register(request).subscribe(r => (result = r));

      expect(api.register).toHaveBeenCalledWith(request);
      expect(api.login).not.toHaveBeenCalled();
      expect(result?.kind).toBe('challenge');
      expect(auth.challenge()?.purpose).toBe('EMAIL_VERIFICATION');
      expect(auth.isAuthenticated()).toBe(false);
    });

    it('logs in when an older backend returns only the user', () => {
      api.register.mockReturnValue(of({id: 'u1', email: 'ana@b.pe'}));
      const auth = setup();
      auth.register(request).subscribe();
      expect(api.login).toHaveBeenCalledWith({email: 'ana@b.pe', password: 'secret123'});
      expect(auth.isAuthenticated()).toBe(true);
    });
  });

  describe('verifyCode', () => {
    it('verifies a login code at the 2FA endpoint and opens the session', () => {
      api.login.mockReturnValue(of(loginChallenge));
      const auth = setup();
      auth.login({email: 'ana@b.pe', password: 'x'}).subscribe();

      let role = '';
      auth.verifyCode('123456').subscribe(u => (role = u.role));

      expect(api.verify).toHaveBeenCalledWith('LOGIN_2FA', {
        challengeId: 'c-login',
        code: '123456',
      });
      expect(role).toBe('PASSENGER');
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.challenge()).toBeNull();
      expect(TestBed.inject(TokenStorage).get()).toBe(passengerToken);
    });

    it('verifies a registration code at the email endpoint', () => {
      const auth = setup();
      auth.register({email: 'a@b.pe', password: 'x', fullName: 'A', phone: '1'}).subscribe();
      auth.verifyCode('654321').subscribe();
      expect(api.verify).toHaveBeenCalledWith('EMAIL_VERIFICATION', {
        challengeId: 'c-email',
        code: '654321',
      });
    });

    it('keeps the challenge when the code is wrong', () => {
      api.login.mockReturnValue(of(loginChallenge));
      api.verify.mockReturnValue(
        throwError(() => httpError(401, {code: 'INVALID_CODE', remainingAttempts: 4})),
      );
      const auth = setup();
      auth.login({email: 'ana@b.pe', password: 'x'}).subscribe();
      let failed = false;
      auth.verifyCode('000000').subscribe({error: () => (failed = true)});
      expect(failed).toBe(true);
      expect(auth.challenge()?.challengeId).toBe('c-login');
      expect(auth.isAuthenticated()).toBe(false);
    });

    it('fails without a pending challenge', () => {
      const auth = setup();
      let failed = false;
      auth.verifyCode('123456').subscribe({error: () => (failed = true)});
      expect(failed).toBe(true);
      expect(api.verify).not.toHaveBeenCalled();
    });
  });

  describe('resendCode', () => {
    it('renews the expiry, the cooldown and the resends left', () => {
      vi.useFakeTimers({now: 1_000_000});
      api.login.mockReturnValue(of(loginChallenge));
      const auth = setup();
      auth.login({email: 'ana@b.pe', password: 'x'}).subscribe();

      vi.setSystemTime(1_100_000);
      auth.resendCode().subscribe();

      expect(api.resend).toHaveBeenCalledWith('c-login');
      expect(auth.challenge()).toMatchObject({
        challengeId: 'c-login',
        expiresAt: 1_100_000 + 300_000,
        resendAvailableAt: 1_100_000 + 60_000,
        remainingResends: 2,
      });
    });

    it('applies a cooldown and an exhausted limit reported by the backend', () => {
      vi.useFakeTimers({now: 1_000_000});
      api.login.mockReturnValue(of(loginChallenge));
      const auth = setup();
      auth.login({email: 'ana@b.pe', password: 'x'}).subscribe();

      auth.delayResend(30);
      expect(auth.challenge()?.resendAvailableAt).toBe(1_030_000);
      auth.markResendsExhausted();
      expect(auth.challenge()?.remainingResends).toBe(0);
    });

    it('fails without a pending challenge', () => {
      const auth = setup();
      let failed = false;
      auth.resendCode().subscribe({error: () => (failed = true)});
      expect(failed).toBe(true);
    });
  });

  it('restores a valid session from storage', () => {
    localStorage.setItem('shareway.accessToken', passengerToken);
    expect(setup().role()).toBe('PASSENGER');
  });

  it('discards an expired token found in storage', () => {
    const expired = fakeJwt({sub: 'u1', role: 'PASSENGER', exp: inMinutes(-1)});
    localStorage.setItem('shareway.accessToken', expired);
    const auth = setup();
    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('shareway.accessToken')).toBeNull();
  });

  it('logs out, clears storage and the pending code, and goes to /login', () => {
    const auth = setup();
    auth.login({email: 'ana@b.pe', password: 'x'}).subscribe();
    auth.register({email: 'a@b.pe', password: 'x', fullName: 'A', phone: '1'}).subscribe();
    auth.logout();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.challenge()).toBeNull();
    expect(localStorage.getItem('shareway.accessToken')).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('clears the pending code on demand', () => {
    const auth = setup();
    auth.register({email: 'a@b.pe', password: 'x', fullName: 'A', phone: '1'}).subscribe();
    auth.clearChallenge();
    expect(auth.challenge()).toBeNull();
  });

  it('logs out automatically when the token expires', () => {
    vi.useFakeTimers();
    const shortLived = fakeJwt({sub: 'u1', role: 'DRIVER', exp: inMinutes(1)});
    api.login.mockReturnValue(of({accessToken: shortLived, tokenType: 'Bearer', expiresIn: 60}));
    const auth = setup();
    auth.login({email: 'a@b.pe', password: 'x'}).subscribe();
    expect(auth.isAuthenticated()).toBe(true);

    vi.advanceTimersByTime(61_000);

    expect(auth.isAuthenticated()).toBe(false);
    expect(notifications.error).toHaveBeenCalledWith('Tu sesión expiró. Inicia sesión nuevamente.');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('maps roles to their home URL', () => {
    const auth = setup();
    expect(auth.homeUrl('PASSENGER')).toBe('/passenger/home');
    expect(auth.homeUrl('DRIVER')).toBe('/driver/home');
    expect(auth.homeUrl('ADMIN')).toBe('/login');
  });

  it('honors a returnUrl only inside the user area', () => {
    const auth = setup();
    expect(auth.landingUrl('PASSENGER', '/passenger/payments')).toBe('/passenger/payments');
    expect(auth.landingUrl('PASSENGER', '/driver/documents')).toBe('/passenger/home');
    expect(auth.landingUrl('DRIVER', '/driver/documents')).toBe('/driver/documents');
    expect(auth.landingUrl('DRIVER')).toBe('/driver/home');
  });
});
