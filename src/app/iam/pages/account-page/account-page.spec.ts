import {HttpErrorResponse} from '@angular/common/http';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormControl, FormGroup} from '@angular/forms';
import {MatDialog} from '@angular/material/dialog';
import {Router, provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {AuthService} from '../../../core/auth/auth.service';
import {CurrentProfile} from '../../../core/auth/current-profile';
import {NotificationService} from '../../../core/notifications/notification.service';
import {DeleteAccountDialog} from '../../components/delete-account-dialog/delete-account-dialog';
import {UserResponse} from '../../model/auth.model';
import {UsersApiService} from '../../services/users-api.service';
import {ACCOUNT_DELETED_MESSAGE, AccountPage, passwordsMatchValidator} from './account-page';

describe('passwordsMatchValidator', () => {
  const check = (newPassword: string, confirmPassword: string) =>
    passwordsMatchValidator(
      new FormGroup({
        newPassword: new FormControl(newPassword),
        confirmPassword: new FormControl(confirmPassword),
      }),
    );

  it('accepts equal passwords and incomplete input', () => {
    expect(check('Nueva1234', 'Nueva1234')).toBeNull();
    expect(check('Nueva1234', '')).toBeNull();
  });

  it('rejects different passwords', () => {
    expect(check('Nueva1234', 'Nueva12345')).toEqual({mismatch: true});
  });
});

describe('AccountPage', () => {
  const user: UserResponse = {
    id: 'u1',
    email: 'ana@b.pe',
    fullName: 'Ana Pérez',
    phone: '987654321',
    role: 'PASSENGER',
    driverStatus: null,
    createdAt: '2026-11-01T10:00:00Z',
  };
  const httpError = (status: number, body: object | null = null) =>
    throwError(() => new HttpErrorResponse({status, error: body}));

  let fixture: ComponentFixture<AccountPage>;
  let api: {
    getMe: ReturnType<typeof vi.fn>;
    updateMe: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
    deleteMe: ReturnType<typeof vi.fn>;
  };
  let auth: {logout: ReturnType<typeof vi.fn>};
  let notifications: {success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>};
  let dialog: {open: ReturnType<typeof vi.fn>};
  let navigate: ReturnType<typeof vi.spyOn>;

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AccountPage);
    await fixture.whenStable();
  }

  beforeEach(() => {
    api = {
      getMe: vi.fn(() => of(user)),
      updateMe: vi.fn((body: object) => of({...user, ...body})),
      changePassword: vi.fn(() => of(undefined)),
      deleteMe: vi.fn(),
    };
    auth = {logout: vi.fn()};
    notifications = {success: vi.fn(), error: vi.fn()};
    dialog = {open: vi.fn(() => ({afterClosed: () => of(true)}))};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {provide: UsersApiService, useValue: api},
        {provide: AuthService, useValue: auth},
        {provide: NotificationService, useValue: notifications},
        {provide: MatDialog, useValue: dialog},
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const input = (id: string) => el().querySelector<HTMLInputElement>(`#${id}`)!;

  function type(id: string, value: string): void {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    input(id).dispatchEvent(new Event('blur'));
  }

  async function submit(index: number): Promise<void> {
    el().querySelectorAll('form')[index].dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function button(label: string): HTMLButtonElement {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(b =>
      b.textContent?.includes(label),
    )!;
  }

  it('shows the profile with the email read only', async () => {
    await create();
    expect(input('account-name').value).toBe('Ana Pérez');
    expect(input('account-phone').value).toBe('987654321');
    expect(input('account-email').value).toBe('ana@b.pe');
    expect(input('account-email').readOnly).toBe(true);
    expect(text()).toContain('El correo no se puede cambiar.');
  });

  it('shows a retry state when the profile cannot be loaded', async () => {
    api.getMe.mockReturnValue(httpError(503));
    await create();
    expect(text()).toContain('No se pudieron cargar tus datos.');
    api.getMe.mockReturnValue(of(user));
    button('Reintentar').click();
    await fixture.whenStable();
    expect(input('account-name').value).toBe('Ana Pérez');
  });

  it('sends only the changed fields and updates the shared profile', async () => {
    await create();
    type('account-phone', '+51911222333');
    await submit(0);
    expect(api.updateMe).toHaveBeenCalledWith({phone: '+51911222333'});
    expect(TestBed.inject(CurrentProfile).profile()?.phone).toBe('+51911222333');
    expect(notifications.success).toHaveBeenCalledWith('Tus datos se actualizaron.');
  });

  it('validates the phone before saving', async () => {
    await create();
    type('account-phone', '123');
    await submit(0);
    expect(api.updateMe).not.toHaveBeenCalled();
    expect(text()).toContain('De 9 a 15 dígitos');
  });

  it('reports that the account actions are not available yet', async () => {
    api.updateMe.mockReturnValue(httpError(405));
    await create();
    type('account-name', 'Ana María');
    await submit(0);
    expect(notifications.error).toHaveBeenCalledWith(
      'Esta opción todavía no está disponible. Intenta más tarde.',
    );
  });

  async function fillPassword(current: string, next: string, confirm = next): Promise<void> {
    type('current-password', current);
    type('new-password', next);
    type('confirm-password', confirm);
    await submit(1);
  }

  it('changes the password and clears the form', async () => {
    await create();
    await fillPassword('Actual123', 'Nueva1234');
    expect(api.changePassword).toHaveBeenCalledWith({
      currentPassword: 'Actual123',
      newPassword: 'Nueva1234',
    });
    expect(notifications.success).toHaveBeenCalledWith('Tu contraseña se actualizó.');
    expect(input('current-password').value).toBe('');
  });

  it('does not send passwords that do not match', async () => {
    await create();
    await fillPassword('Actual123', 'Nueva1234', 'Nueva9999');
    expect(api.changePassword).not.toHaveBeenCalled();
    expect(text()).toContain('Las contraseñas no coinciden.');
  });

  it('shows a wrong current password on its field and keeps the session', async () => {
    api.changePassword.mockReturnValue(
      httpError(422, {status: 422, code: 'INVALID_CURRENT_PASSWORD'}),
    );
    await create();
    await fillPassword('Mala1234', 'Nueva1234');
    expect(text()).toContain('La contraseña actual no es correcta.');
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('asks for a different new password on PASSWORD_UNCHANGED', async () => {
    api.changePassword.mockReturnValue(httpError(422, {status: 422, code: 'PASSWORD_UNCHANGED'}));
    await create();
    await fillPassword('Actual123', 'Actual123');
    expect(text()).toContain('La nueva contraseña debe ser distinta de la actual.');
  });

  it('logs out and goes to the landing page after deleting the account', async () => {
    await create();
    button('Eliminar mi cuenta').click();
    expect(dialog.open).toHaveBeenCalledWith(DeleteAccountDialog, expect.any(Object));
    expect(auth.logout).toHaveBeenCalledWith({redirect: false});
    expect(notifications.success).toHaveBeenCalledWith(ACCOUNT_DELETED_MESSAGE);
    expect(navigate).toHaveBeenCalledWith('/');
    expect(TestBed.inject(CurrentProfile).profile()).toBeNull();
  });

  it('keeps the session when the dialog is cancelled', async () => {
    dialog.open.mockReturnValue({afterClosed: () => of(false)});
    await create();
    button('Eliminar mi cuenta').click();
    expect(auth.logout).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
