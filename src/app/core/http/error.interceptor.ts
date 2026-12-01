import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import {inject} from '@angular/core';
import {catchError, throwError} from 'rxjs';
import {AuthService} from '../auth/auth.service';
import {NotificationService} from '../notifications/notification.service';
import {PUBLIC_REQUEST} from './auth.interceptor';
import {HANDLED_ERROR_CODES, codeMessage, errorCode} from './error-codes';

/**
 * Lets a caller handle some HTTP statuses itself (for example a 404 that just
 * means "not created yet") without the global snackbar.
 */
export const SILENT_STATUSES = new HttpContextToken<readonly number[]>(() => []);

export const SERVICE_STARTING_MESSAGE = 'El servicio está iniciando, intenta en unos segundos';
export const SESSION_EXPIRED_MESSAGE = 'Tu sesión expiró. Inicia sesión nuevamente.';

const FALLBACK_MESSAGES: Record<number, string> = {
  0: 'No se pudo conectar con el servidor. Revisa tu conexión.',
  400: 'Los datos enviados no son válidos.',
  401: 'Correo o contraseña incorrectos.',
  403: 'No tienes permiso para realizar esta acción.',
  404: 'No se encontró el recurso solicitado.',
  409: 'La operación entra en conflicto con datos existentes.',
  422: 'No se pudo completar la operación. Revisa los datos.',
};

/** Gateway statuses that mean a Render service is down or waking up. */
const STARTING_STATUSES = [502, 503, 504];

/** Extracts the `message` field of the backend error JSON, if any. */
export function backendMessage(error: HttpErrorResponse): string | null {
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = (body as {message: unknown}).message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return null;
}

/** Spanish message to show for an HTTP error. */
export function errorMessage(error: HttpErrorResponse): string {
  if (STARTING_STATUSES.includes(error.status)) {
    return SERVICE_STARTING_MESSAGE;
  }
  return (
    codeMessage(errorCode(error)) ??
    backendMessage(error) ??
    FALLBACK_MESSAGES[error.status] ??
    'Ocurrió un error inesperado. Intenta nuevamente.'
  );
}

/**
 * Public auth endpoints: a 401 there means wrong credentials or a wrong
 * code, never an expired session.
 */
const AUTH_ENDPOINTS = /\/auth\/(login|register|email\/verify|2fa\/verify|challenges\/resend)$/;

function isAuthRequest(req: HttpRequest<unknown>): boolean {
  return AUTH_ENDPOINTS.test(req.url);
}

/**
 * A wrong password is never an expired session. The backend answers 422
 * (which never logs out); this also covers a 401 sent by mistake.
 */
const WRONG_PASSWORD_CODES: readonly string[] = ['INVALID_CURRENT_PASSWORD'];

function endsSession(req: HttpRequest<unknown>, error: HttpErrorResponse): boolean {
  return (
    error.status === 401 &&
    !isAuthRequest(req) &&
    !req.context.get(PUBLIC_REQUEST) &&
    !WRONG_PASSWORD_CODES.includes(errorCode(error) ?? '')
  );
}

function isHandled(req: HttpRequest<unknown>, error: HttpErrorResponse): boolean {
  const code = errorCode(error);
  return (
    req.context.get(SILENT_STATUSES).includes(error.status) ||
    (code !== null && req.context.get(HANDLED_ERROR_CODES).includes(code))
  );
}

/**
 * Shows backend errors in a snackbar. A 401 outside of the public auth
 * endpoints means the session is no longer valid: it logs out and goes to
 * /login. Other statuses, such as the 422 of a wrong current password,
 * keep the session.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const notifications = inject(NotificationService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      if (endsSession(req, error)) {
        auth.logout({message: SESSION_EXPIRED_MESSAGE});
      } else if (!isHandled(req, error)) {
        notifications.error(errorMessage(error));
      }
      return throwError(() => error);
    }),
  );
};
