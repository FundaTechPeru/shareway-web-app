import {HttpContextToken, HttpErrorResponse} from '@angular/common/http';

/** `code` values sent by Driver Management (verification flow and account). */
export type AuthErrorCode =
  | 'INVALID_CODE'
  | 'CODE_EXPIRED'
  | 'CHALLENGE_LOCKED'
  | 'CHALLENGE_UNAVAILABLE'
  | 'RESEND_COOLDOWN'
  | 'RESEND_LIMIT_REACHED'
  | 'EMAIL_DELIVERY_FAILED'
  | 'EMAIL_NOT_VERIFIED'
  | 'INVALID_CURRENT_PASSWORD'
  | 'PASSWORD_UNCHANGED'
  | 'ADMIN_ACCOUNT';

/** Spanish text for each known error code; it wins over the backend message. */
export const ERROR_CODE_MESSAGES: Record<AuthErrorCode, string> = {
  INVALID_CODE: 'El código es incorrecto.',
  CODE_EXPIRED: 'El código venció. Pide uno nuevo.',
  CHALLENGE_LOCKED: 'Superaste los intentos permitidos. Vuelve a iniciar sesión.',
  CHALLENGE_UNAVAILABLE: 'Este código ya no es válido. Vuelve a iniciar sesión.',
  RESEND_COOLDOWN: 'Espera un momento antes de pedir otro código.',
  RESEND_LIMIT_REACHED: 'Ya no puedes pedir más códigos. Vuelve a iniciar sesión.',
  EMAIL_DELIVERY_FAILED: 'No pudimos enviar el correo. Intenta más tarde.',
  EMAIL_NOT_VERIFIED: 'Confirma tu correo para ingresar.',
  INVALID_CURRENT_PASSWORD: 'La contraseña actual no es correcta.',
  PASSWORD_UNCHANGED: 'La nueva contraseña debe ser distinta de la actual.',
  ADMIN_ACCOUNT: 'Esta cuenta no se puede eliminar desde aquí.',
};

/**
 * Error codes the caller shows itself (for example inline on /verify), so
 * the error interceptor does not open the snackbar for them.
 */
export const HANDLED_ERROR_CODES = new HttpContextToken<readonly string[]>(() => []);

/** The JSON body of a backend error, or null. */
export function errorBody(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
}

/** The `code` field of a backend error, or null. */
export function errorCode(error: unknown): string | null {
  const code = errorBody(error)?.['code'];
  return typeof code === 'string' ? code : null;
}

/** A numeric field of the error body (for example `remainingAttempts`). */
export function errorNumber(error: unknown, ...fields: string[]): number | null {
  const body = errorBody(error);
  for (const field of fields) {
    const value = body?.[field];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  return null;
}

/** Spanish message for a known error code, or null. */
export function codeMessage(code: string | null): string | null {
  return code && code in ERROR_CODE_MESSAGES ? ERROR_CODE_MESSAGES[code as AuthErrorCode] : null;
}
