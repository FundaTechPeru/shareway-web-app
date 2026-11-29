import {Injectable, computed, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Observable, catchError, map, of, switchMap, throwError} from 'rxjs';
import {
  ChallengeResponse,
  LoginRequest,
  RegisterRequest,
  ResendResponse,
  Role,
  VerificationPurpose,
  isChallenge,
} from '../../iam/model/auth.model';
import {AuthApiService} from '../../iam/services/auth-api.service';
import {codeMessage, errorBody, errorCode} from '../http/error-codes';
import {NotificationService} from '../notifications/notification.service';
import {AuthUser, isExpired, parseAuthUser} from './jwt';
import {TokenStorage} from './token-storage';

/** setTimeout cannot wait longer than ~24.8 days. */
const MAX_TIMEOUT_MS = 2_147_483_647;

interface Session {
  token: string;
  user: AuthUser;
}

/** A pending email verification or 2FA code, with absolute times in epoch ms. */
export interface ActiveChallenge extends ChallengeResponse {
  expiresAt: number;
  resendAvailableAt: number;
  /** Resends left, once the backend has said it; null before the first resend. */
  remainingResends: number | null;
}

/** What login and register end in: a session, or a code to verify on /verify. */
export type AuthResult =
  {kind: 'token'; user: AuthUser} | ({kind: 'challenge'} & ChallengeResponse);

/** Holds the session as signals and handles login, register, 2FA and logout. */
@Injectable({providedIn: 'root'})
export class AuthService {
  private readonly api = inject(AuthApiService);
  private readonly storage = inject(TokenStorage);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  private readonly session = signal<Session | null>(null);
  /** Lives in memory only, never in localStorage: a reload goes back to /login. */
  private readonly pendingChallenge = signal<ActiveChallenge | null>(null);
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;

  readonly currentUser = computed(() => this.session()?.user ?? null);
  readonly role = computed<Role | null>(() => this.currentUser()?.role ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly challenge = this.pendingChallenge.asReadonly();

  constructor() {
    const token = this.storage.get();
    if (token && !this.startSession(token)) {
      this.storage.clear();
    }
  }

  /** Raw access token for the Authorization header. */
  accessToken(): string | null {
    return this.session()?.token ?? null;
  }

  /**
   * Checks the password. Depending on the backend it ends in a session (2FA
   * off) or in a challenge: LOGIN_2FA, or EMAIL_VERIFICATION when the account
   * is still waiting for its email to be confirmed (403 EMAIL_NOT_VERIFIED).
   */
  login(credentials: LoginRequest): Observable<AuthResult> {
    return this.api.login(credentials).pipe(
      map((response): AuthResult =>
        isChallenge(response)
          ? this.startChallenge(response, 'LOGIN_2FA')
          : {kind: 'token', user: this.openSession(response.accessToken)},
      ),
      catchError((error: unknown) => {
        if (errorCode(error) !== 'EMAIL_NOT_VERIFIED') {
          return throwError(() => error);
        }
        const body = errorBody(error);
        if (isChallenge(body)) {
          return of(this.startChallenge(body, 'EMAIL_VERIFICATION'));
        }
        this.notifications.error(codeMessage('EMAIL_NOT_VERIFIED')!);
        return throwError(() => error);
      }),
    );
  }

  /**
   * Registers a passenger. The backend answers with an email verification
   * challenge; an older backend without one is followed by a normal login.
   */
  register(request: RegisterRequest): Observable<AuthResult> {
    return this.api
      .register(request)
      .pipe(
        switchMap(response =>
          isChallenge(response)
            ? of(this.startChallenge(response, 'EMAIL_VERIFICATION'))
            : this.login({email: request.email, password: request.password}),
        ),
      );
  }

  /** Sends the 6-digit code of the active challenge and opens the session. */
  verifyCode(code: string): Observable<AuthUser> {
    const challenge = this.pendingChallenge();
    if (!challenge) {
      return throwError(() => new Error('There is no code to verify.'));
    }
    return this.api.verify(challenge.purpose, {challengeId: challenge.challengeId, code}).pipe(
      map(response => {
        const user = this.openSession(response.accessToken);
        this.pendingChallenge.set(null);
        return user;
      }),
    );
  }

  /** Asks for a new code; the previous one stops working. */
  resendCode(): Observable<ResendResponse> {
    const challenge = this.pendingChallenge();
    if (!challenge) {
      return throwError(() => new Error('There is no code to resend.'));
    }
    return this.api.resend(challenge.challengeId).pipe(
      map(response => {
        const now = Date.now();
        this.pendingChallenge.set({
          ...challenge,
          expiresIn: response.expiresIn,
          resendAvailableIn: response.resendAvailableIn,
          expiresAt: now + response.expiresIn * 1000,
          resendAvailableAt: now + response.resendAvailableIn * 1000,
          remainingResends: response.remainingResends ?? challenge.remainingResends,
        });
        return response;
      }),
    );
  }

  /** The backend asked to wait (RESEND_COOLDOWN) before the next resend. */
  delayResend(seconds: number): void {
    this.pendingChallenge.update(c =>
      c ? {...c, resendAvailableAt: Date.now() + seconds * 1000} : c,
    );
  }

  /** No more resends are allowed (RESEND_LIMIT_REACHED). */
  markResendsExhausted(): void {
    this.pendingChallenge.update(c => (c ? {...c, remainingResends: 0} : c));
  }

  clearChallenge(): void {
    this.pendingChallenge.set(null);
  }

  /** Ends the session; by default navigates to /login. */
  logout(options: {redirect?: boolean; message?: string} = {}): void {
    this.clearTimer();
    this.session.set(null);
    this.pendingChallenge.set(null);
    this.storage.clear();
    if (options.message) {
      this.notifications.error(options.message);
    }
    if (options.redirect ?? true) {
      void this.router.navigateByUrl('/login');
    }
  }

  /** Landing URL for a role; ADMIN has no place in this app. */
  homeUrl(role: Role | null = this.role()): string {
    switch (role) {
      case 'PASSENGER':
        return '/passenger/home';
      case 'DRIVER':
        return '/driver/home';
      default:
        return '/login';
    }
  }

  /**
   * Where to go after logging in: the returnUrl when it belongs to the
   * user's own area, otherwise the role home.
   */
  landingUrl(role: Role, returnUrl?: string | null): string {
    const area = role === 'DRIVER' ? '/driver/' : '/passenger/';
    return returnUrl?.startsWith(area) ? returnUrl : this.homeUrl(role);
  }

  private startChallenge(
    response: ChallengeResponse,
    fallbackPurpose: VerificationPurpose,
  ): AuthResult {
    const now = Date.now();
    const fields: ChallengeResponse = {
      purpose: response.purpose ?? fallbackPurpose,
      challengeId: response.challengeId,
      maskedEmail: response.maskedEmail ?? '',
      expiresIn: response.expiresIn ?? 0,
      resendAvailableIn: response.resendAvailableIn ?? 0,
    };
    if (response.twoFactorRequired !== undefined) {
      fields.twoFactorRequired = response.twoFactorRequired;
    }
    this.pendingChallenge.set({
      ...fields,
      expiresAt: now + fields.expiresIn * 1000,
      resendAvailableAt: now + fields.resendAvailableIn * 1000,
      remainingResends: null,
    });
    return {kind: 'challenge', ...fields};
  }

  /** Starts and stores a session from a fresh token, or throws. */
  private openSession(token: string): AuthUser {
    const user = this.startSession(token);
    if (!user) {
      throw new Error('The access token could not be read.');
    }
    this.storage.set(token);
    return user;
  }

  private startSession(token: string): AuthUser | null {
    const user = parseAuthUser(token);
    if (!user || isExpired(user)) {
      return null;
    }
    this.session.set({token, user});
    this.scheduleExpiry(user);
    return user;
  }

  private scheduleExpiry(user: AuthUser): void {
    this.clearTimer();
    if (user.expiresAt === null) {
      return;
    }
    const delay = Math.min(user.expiresAt - Date.now(), MAX_TIMEOUT_MS);
    this.expiryTimer = setTimeout(
      () => this.logout({message: 'Tu sesión expiró. Inicia sesión nuevamente.'}),
      delay,
    );
  }

  private clearTimer(): void {
    if (this.expiryTimer !== null) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
  }
}
