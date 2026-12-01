import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {environment} from '../../../environments/environment';
import {CurrentProfile} from '../../core/auth/current-profile';
import {HANDLED_ERROR_CODES} from '../../core/http/error-codes';
import {SILENT_STATUSES} from '../../core/http/error.interceptor';
import {UserResponse} from '../model/auth.model';
import {UsersApiService} from './users-api.service';

describe('UsersApiService', () => {
  const url = `${environment.apiBaseUrl}/users/me`;
  const user: UserResponse = {
    id: 'u1',
    email: 'ana@b.pe',
    fullName: 'Ana Pérez',
    phone: '987654321',
    role: 'PASSENGER',
    driverStatus: null,
    createdAt: '2026-11-01T10:00:00Z',
  };
  let http: HttpTestingController;
  let service: UsersApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(UsersApiService);
  });

  afterEach(() => http.verify());

  it('patches the name and phone and returns the user', () => {
    let result: UserResponse | null = null;
    service.updateMe({fullName: 'Ana P.', phone: '+51987654321'}).subscribe(u => (result = u));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({fullName: 'Ana P.', phone: '+51987654321'});
    expect(req.request.context.get(SILENT_STATUSES)).toEqual([404, 405]);
    req.flush({...user, fullName: 'Ana P.'});
    expect(result!.fullName).toBe('Ana P.');
  });

  it('changes the password with PUT and handles the 422 codes itself', () => {
    let done = false;
    service
      .changePassword({currentPassword: 'Actual123', newPassword: 'Nueva1234'})
      .subscribe(() => (done = true));
    const req = http.expectOne(`${url}/password`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({currentPassword: 'Actual123', newPassword: 'Nueva1234'});
    expect(req.request.context.get(HANDLED_ERROR_CODES)).toEqual([
      'INVALID_CURRENT_PASSWORD',
      'PASSWORD_UNCHANGED',
    ]);
    req.flush(null, {status: 204, statusText: 'No Content'});
    expect(done).toBe(true);
  });

  it('deletes the account with POST /users/me/deletion', () => {
    service.deleteMe({password: 'Actual123'}).subscribe();
    const req = http.expectOne(`${url}/deletion`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({password: 'Actual123'});
    expect(req.request.context.get(HANDLED_ERROR_CODES)).toEqual([
      'INVALID_CURRENT_PASSWORD',
      'ADMIN_ACCOUNT',
    ]);
    req.flush(null, {status: 204, statusText: 'No Content'});
  });

  describe('CurrentProfile', () => {
    it('keeps the loaded profile and lets the page replace it', () => {
      const store = TestBed.inject(CurrentProfile);
      expect(store.profile()).toBeNull();

      store.load().subscribe();
      http.expectOne(url).flush(user);
      expect(store.profile()?.fullName).toBe('Ana Pérez');

      store.set({...user, fullName: 'Ana P.'});
      expect(store.profile()?.fullName).toBe('Ana P.');

      store.clear();
      expect(store.profile()).toBeNull();
    });

    it('keeps the previous profile when reloading fails', () => {
      const store = TestBed.inject(CurrentProfile);
      store.set(user);
      store.load().subscribe({error: () => undefined});
      http.expectOne(url).flush(null, {status: 503, statusText: 'Unavailable'});
      expect(store.profile()).toEqual(user);
    });
  });
});
