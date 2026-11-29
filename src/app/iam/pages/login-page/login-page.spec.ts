import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Router, provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {AuthService} from '../../../core/auth/auth.service';
import {AuthUser} from '../../../core/auth/jwt';
import {Role} from '../../model/auth.model';
import {LoginPage} from './login-page';

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let auth: {
    login: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    landingUrl: (role: Role, returnUrl?: string) => string;
  };
  let navigate: ReturnType<typeof vi.spyOn>;
  let navigateTo: ReturnType<typeof vi.spyOn>;

  const userWith = (role: Role): AuthUser => ({id: 'u1', email: 'a@b.pe', role, expiresAt: null});
  const tokenFor = (role: Role) => ({kind: 'token', user: userWith(role)});
  const challenge = {
    kind: 'challenge',
    purpose: 'LOGIN_2FA',
    challengeId: 'c1',
    maskedEmail: 'a***@b.pe',
    expiresIn: 300,
    resendAvailableIn: 60,
  };

  beforeEach(async () => {
    auth = {
      login: vi.fn(() => of(tokenFor('PASSENGER'))),
      logout: vi.fn(),
      landingUrl: (role, returnUrl) => {
        const area = role === 'DRIVER' ? '/driver/' : '/passenger/';
        return returnUrl?.startsWith(area) ? returnUrl : `${area}home`;
      },
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), {provide: AuthService, useValue: auth}],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    navigateTo = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
  });

  const el = () => fixture.nativeElement as HTMLElement;

  function setInput(name: string, value: string): void {
    const input = el().querySelector<HTMLInputElement>(`input[formControlName=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function fillAndSubmit(email: string, password: string): Promise<void> {
    setInput('email', email);
    setInput('password', password);
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  it('does not call the API when the form is invalid', async () => {
    await fillAndSubmit('not-an-email', '');
    expect(auth.login).not.toHaveBeenCalled();
    expect(el().textContent).toContain('Ingresa un correo válido.');
    expect(el().textContent).toContain('Ingresa tu contraseña.');
  });

  it('logs in and goes to the passenger home', async () => {
    await fillAndSubmit('ana@b.pe', 'secret123');
    expect(auth.login).toHaveBeenCalledWith({email: 'ana@b.pe', password: 'secret123'});
    expect(navigate).toHaveBeenCalledWith('/passenger/home');
  });

  it('sends drivers to the driver home', async () => {
    auth.login.mockReturnValue(of(tokenFor('DRIVER')));
    await fillAndSubmit('d@b.pe', 'secret123');
    expect(navigate).toHaveBeenCalledWith('/driver/home');
  });

  it('honors a returnUrl inside the user area only', async () => {
    fixture.componentRef.setInput('returnUrl', '/passenger/payments');
    await fillAndSubmit('ana@b.pe', 'secret123');
    expect(navigate).toHaveBeenCalledWith('/passenger/payments');

    fixture.componentRef.setInput('returnUrl', '/driver/documents');
    await fillAndSubmit('ana@b.pe', 'secret123');
    expect(navigate).toHaveBeenLastCalledWith('/passenger/home');
  });

  it('continues on /verify when a code is required', async () => {
    auth.login.mockReturnValue(of(challenge));
    await fillAndSubmit('ana@b.pe', 'secret123');
    expect(navigateTo).toHaveBeenCalledWith(['/verify'], {});
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the returnUrl for after the code', async () => {
    auth.login.mockReturnValue(of(challenge));
    fixture.componentRef.setInput('returnUrl', '/passenger/payments');
    await fillAndSubmit('ana@b.pe', 'secret123');
    expect(navigateTo).toHaveBeenCalledWith(['/verify'], {
      queryParams: {returnUrl: '/passenger/payments'},
    });
  });

  it('shows the admin notice and ends the admin session', async () => {
    auth.login.mockReturnValue(of(tokenFor('ADMIN')));
    await fillAndSubmit('admin@b.pe', 'secret123');
    expect(auth.logout).toHaveBeenCalledWith({redirect: false});
    expect(navigate).not.toHaveBeenCalled();
    expect(el().textContent).toContain('panel de administración');
  });

  it('re-enables the form after an error', async () => {
    auth.login.mockReturnValue(throwError(() => new Error('401')));
    await fillAndSubmit('ana@b.pe', 'wrong123');
    const button = el().querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(button.disabled).toBe(false);
  });
});
