import {HttpClient, HttpContext} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable} from 'rxjs';
import {environment} from '../../../environments/environment';
import {HANDLED_ERROR_CODES} from '../../core/http/error-codes';
import {SILENT_STATUSES} from '../../core/http/error.interceptor';
import {
  ChangePasswordRequest,
  DeleteAccountRequest,
  UpdateProfileRequest,
  UserResponse,
} from '../model/auth.model';

/**
 * Statuses the account page shows itself: 404 and 405 mean the backend
 * does not have the account endpoints yet.
 */
export const ACCOUNT_UNAVAILABLE_STATUSES: readonly number[] = [404, 405];

/** Current-user endpoints (`/users/me`). */
@Injectable({providedIn: 'root'})
export class UsersApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/users`;

  getMe(): Observable<UserResponse> {
    return this.http.get<UserResponse>(`${this.baseUrl}/me`);
  }

  // TODO(backend): PATCH /users/me, PUT /users/me/password and
  // POST /users/me/deletion are planned in Driver Management (US-36) and not
  // deployed yet; until then the account page reports them as unavailable.

  /** Changes the name and/or the phone; answers with the updated user. */
  updateMe(request: UpdateProfileRequest): Observable<UserResponse> {
    return this.http.patch<UserResponse>(`${this.baseUrl}/me`, request, {
      context: new HttpContext().set(SILENT_STATUSES, ACCOUNT_UNAVAILABLE_STATUSES),
    });
  }

  /** 422 `INVALID_CURRENT_PASSWORD` or `PASSWORD_UNCHANGED` are shown by the page. */
  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/me/password`, request, {
      context: new HttpContext()
        .set(SILENT_STATUSES, ACCOUNT_UNAVAILABLE_STATUSES)
        .set(HANDLED_ERROR_CODES, ['INVALID_CURRENT_PASSWORD', 'PASSWORD_UNCHANGED']),
    });
  }

  /** Anonymizes the account. 422 `INVALID_CURRENT_PASSWORD` or 403 `ADMIN_ACCOUNT`. */
  deleteMe(request: DeleteAccountRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/me/deletion`, request, {
      context: new HttpContext()
        .set(SILENT_STATUSES, ACCOUNT_UNAVAILABLE_STATUSES)
        .set(HANDLED_ERROR_CODES, ['INVALID_CURRENT_PASSWORD', 'ADMIN_ACCOUNT']),
    });
  }
}
