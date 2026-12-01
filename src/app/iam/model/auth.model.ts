/** User roles issued by the Driver Management service. */
export type Role = 'PASSENGER' | 'DRIVER' | 'ADMIN';

export type DriverStatus = 'PENDING_VERIFICATION' | 'VERIFIED';

/** POST /auth/register */
export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phone: string;
}

/** POST /auth/login */
export interface LoginRequest {
  email: string;
  password: string;
}

/** 200 of login (2FA off), /auth/email/verify and /auth/2fa/verify. */
export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export type VerificationPurpose = 'EMAIL_VERIFICATION' | 'LOGIN_2FA';

/**
 * A pending verification: a 6-digit code was sent by email. Returned by
 * register (201), login (202) and inside the 403 `EMAIL_NOT_VERIFIED` error.
 * `expiresIn` and `resendAvailableIn` are seconds.
 */
export interface ChallengeResponse {
  twoFactorRequired?: boolean;
  purpose: VerificationPurpose;
  challengeId: string;
  maskedEmail: string;
  expiresIn: number;
  resendAvailableIn: number;
}

/** POST /auth/login: a token when 2FA is off, otherwise a challenge. */
export type LoginResponse = TokenResponse | ChallengeResponse;

/**
 * POST /auth/register: the new user plus the email verification challenge.
 * Every field is optional so an older backend (user only) is still accepted.
 */
export type RegisterResponse = Partial<UserResponse> & Partial<ChallengeResponse>;

/** POST /auth/email/verify and /auth/2fa/verify */
export interface VerifyCodeRequest {
  challengeId: string;
  /** Exactly 6 digits. */
  code: string;
}

/** POST /auth/challenges/resend (202) */
export interface ResendResponse {
  expiresIn: number;
  resendAvailableIn: number;
  remainingResends?: number;
}

export function isChallenge(body: unknown): body is ChallengeResponse {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as {challengeId?: unknown}).challengeId === 'string'
  );
}

/** GET /users/me */
export interface UserResponse {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: Role;
  driverStatus: DriverStatus | null;
  createdAt: string;
}

/** PATCH /users/me: at least one field. The email cannot be changed. */
export interface UpdateProfileRequest {
  fullName?: string;
  phone?: string;
}

/** PUT /users/me/password (204). */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/** POST /users/me/deletion (204). */
export interface DeleteAccountRequest {
  password: string;
}
