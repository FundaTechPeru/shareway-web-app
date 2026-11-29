import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {environment} from '../../../environments/environment';
import {HANDLED_ERROR_CODES} from '../../core/http/error-codes';
import {LoginResponse} from '../model/auth.model';
import {AuthApiService} from './auth-api.service';
import {UsersApiService} from './users-api.service';

describe('IAM API services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts credentials to /auth/login', () => {
    let token = '';
    TestBed.inject(AuthApiService)
      .login({email: 'a@b.pe', password: 'secret123'})
      .subscribe(r => (token = 'accessToken' in r ? r.accessToken : ''));

    const req = http.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({email: 'a@b.pe', password: 'secret123'});
    req.flush({accessToken: 'jwt', tokenType: 'Bearer', expiresIn: 3600});
    expect(token).toBe('jwt');
  });

  it('returns the LOGIN_2FA challenge of a 202 and lets the caller handle EMAIL_NOT_VERIFIED', () => {
    let response: LoginResponse | undefined;
    TestBed.inject(AuthApiService)
      .login({email: 'a@b.pe', password: 'secret123'})
      .subscribe(r => (response = r));

    const req = http.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(req.request.context.get(HANDLED_ERROR_CODES)).toEqual(['EMAIL_NOT_VERIFIED']);
    const challenge = {
      twoFactorRequired: true,
      purpose: 'LOGIN_2FA',
      challengeId: 'c1',
      maskedEmail: 'a***@b.pe',
      expiresIn: 300,
      resendAvailableIn: 60,
    };
    req.flush(challenge, {status: 202, statusText: 'Accepted'});
    expect(response).toEqual(challenge);
  });

  it.each([
    ['EMAIL_VERIFICATION', 'email/verify'],
    ['LOGIN_2FA', '2fa/verify'],
  ] as const)('verifies a %s code at /auth/%s', (purpose, path) => {
    let token = '';
    TestBed.inject(AuthApiService)
      .verify(purpose, {challengeId: 'c1', code: '123456'})
      .subscribe(r => (token = r.accessToken));

    const req = http.expectOne(`${environment.apiBaseUrl}/auth/${path}`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({challengeId: 'c1', code: '123456'});
    expect(req.request.context.get(HANDLED_ERROR_CODES)).toContain('INVALID_CODE');
    req.flush({accessToken: 'jwt', tokenType: 'Bearer', expiresIn: 3600});
    expect(token).toBe('jwt');
  });

  it('asks for a new code at /auth/challenges/resend', () => {
    let remaining: number | undefined;
    TestBed.inject(AuthApiService)
      .resend('c1')
      .subscribe(r => (remaining = r.remainingResends));

    const req = http.expectOne(`${environment.apiBaseUrl}/auth/challenges/resend`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({challengeId: 'c1'});
    expect(req.request.context.get(HANDLED_ERROR_CODES)).toEqual(
      expect.arrayContaining(['RESEND_COOLDOWN', 'RESEND_LIMIT_REACHED', 'EMAIL_DELIVERY_FAILED']),
    );
    req.flush(
      {expiresIn: 300, resendAvailableIn: 60, remainingResends: 2},
      {status: 202, statusText: 'Accepted'},
    );
    expect(remaining).toBe(2);
  });

  it('posts the new passenger to /auth/register', () => {
    const body = {
      email: 'a@b.pe',
      password: 'secret123',
      fullName: 'Ana Pérez',
      phone: '+51987654321',
    };
    TestBed.inject(AuthApiService).register(body).subscribe();

    const req = http.expectOne(`${environment.apiBaseUrl}/auth/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({id: 'u1', ...body, role: 'PASSENGER'}, {status: 201, statusText: 'Created'});
  });

  it('gets the current user from /users/me', () => {
    let name = '';
    TestBed.inject(UsersApiService)
      .getMe()
      .subscribe(u => (name = u.fullName));

    const req = http.expectOne(`${environment.apiBaseUrl}/users/me`);
    expect(req.request.method).toBe('GET');
    req.flush({id: 'u1', fullName: 'Ana Pérez'});
    expect(name).toBe('Ana Pérez');
  });
});
