import {Injectable, inject, signal} from '@angular/core';
import {Observable, tap} from 'rxjs';
import {UserResponse} from '../../iam/model/auth.model';
import {UsersApiService} from '../../iam/services/users-api.service';

/**
 * The `/users/me` profile of the logged-in user, shared by the shell (name
 * in the sidebar) and the account page, so an edited name shows everywhere.
 */
@Injectable({providedIn: 'root'})
export class CurrentProfile {
  private readonly api = inject(UsersApiService);
  private readonly state = signal<UserResponse | null>(null);

  readonly profile = this.state.asReadonly();

  /** Fetches the profile again; errors reach the caller. */
  load(): Observable<UserResponse> {
    return this.api.getMe().pipe(tap(user => this.state.set(user)));
  }

  set(user: UserResponse): void {
    this.state.set(user);
  }

  clear(): void {
    this.state.set(null);
  }
}
