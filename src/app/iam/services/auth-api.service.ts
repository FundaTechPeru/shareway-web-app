import {HttpClient, HttpContext} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable} from 'rxjs';
import {environment} from '../../../environments/environment';
import {AuthErrorCode, HANDLED_ERROR_CODES} from '../../core/http/error-codes';
import {
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  ResendResponse,
  TokenResponse,
  VerificationPurpose,
  VerifyCodeRequest,
} from '../model/auth.model';

/** Codes the /verify page shows inline instead of in a snackbar. */
const VERIFY_CODES: AuthErrorCode[] = [
  'INVALID_CODE',
  'CODE_EXPIRED',
  'CHALLENGE_LOCKED',
  'CHALLENGE_UNAVAILABLE',
];
const RESEND_CODES: AuthErrorCode[] = [
  'RESEND_COOLDOWN',
  'RESEND_LIMIT_REACHED',
  'EMAIL_DELIVERY_FAILED',
  'CHALLENGE_LOCKED',
  'CHALLENGE_UNAVAILABLE',
];

const VERIFY_PATHS: Record<VerificationPurpose, string> = {
  EMAIL_VERIFICATION: 'email/verify',
  LOGIN_2FA: '2fa/verify',
};

function handled(codes: AuthErrorCode[]): HttpContext {
  return new HttpContext().set(HANDLED_ERROR_CODES, codes);
}

/** Public authentication endpoints (`/auth`), including email verification and 2FA. */
@Injectable({providedIn: 'root'})
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/auth`;

  /**
   * 200 with a token (2FA off), 202 with a LOGIN_2FA challenge, or 403
   * `EMAIL_NOT_VERIFIED` with an email verification challenge.
   */
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/login`, request, {
      context: handled(['EMAIL_NOT_VERIFIED']),
    });
  }

  /** 201 with the user and an EMAIL_VERIFICATION challenge. */
  register(request: RegisterRequest): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(`${this.baseUrl}/register`, request);
  }

  /** POST /auth/email/verify or /auth/2fa/verify, depending on the purpose. */
  verify(purpose: VerificationPurpose, request: VerifyCodeRequest): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/${VERIFY_PATHS[purpose]}`, request, {
      context: handled(VERIFY_CODES),
    });
  }

  resend(challengeId: string): Observable<ResendResponse> {
    return this.http.post<ResendResponse>(
      `${this.baseUrl}/challenges/resend`,
      {challengeId},
      {context: handled(RESEND_CODES)},
    );
  }
}
