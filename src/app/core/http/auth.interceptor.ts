import {HttpContextToken, HttpInterceptorFn} from '@angular/common/http';
import {inject} from '@angular/core';
import {environment} from '../../../environments/environment';
import {AuthService} from '../auth/auth.service';

/**
 * Marks a request to a public endpoint (for example the emergency tracking
 * link): it is sent without the session token, and a 401 does not end the
 * session of a user who happens to be logged in.
 */
export const PUBLIC_REQUEST = new HttpContextToken<boolean>(() => false);

/** Adds `Authorization: Bearer <token>` to every request sent to the gateway. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).accessToken();
  if (!token || !req.url.startsWith(environment.apiBaseUrl) || req.context.get(PUBLIC_REQUEST)) {
    return next(req);
  }
  return next(req.clone({setHeaders: {Authorization: `Bearer ${token}`}}));
};
