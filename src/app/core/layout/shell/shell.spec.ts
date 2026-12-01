import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {Role} from '../../../iam/model/auth.model';
import {UsersApiService} from '../../../iam/services/users-api.service';
import {AuthService} from '../../auth/auth.service';
import {Shell} from './shell';

describe('Shell', () => {
  const role = signal<Role | null>('PASSENGER');
  let logout: ReturnType<typeof vi.fn>;
  let getMe: ReturnType<typeof vi.fn>;

  async function create(): Promise<ComponentFixture<Shell>> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            role,
            currentUser: () => ({id: 'u1', email: 'ana@b.pe', role: role(), expiresAt: null}),
            homeUrl: () => '/passenger/home',
            logout,
          },
        },
        {provide: UsersApiService, useValue: {getMe}},
      ],
    });
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    role.set('PASSENGER');
    logout = vi.fn();
    getMe = vi.fn(() => of({fullName: 'Ana Pérez'}));
  });

  const text = (f: ComponentFixture<Shell>) => (f.nativeElement as HTMLElement).textContent ?? '';

  it('shows the brand and the user name from /users/me', async () => {
    const fixture = await create();
    expect(text(fixture)).toContain('ShareWay');
    const name = (fixture.nativeElement as HTMLElement).querySelector('[data-testid=user-name]');
    expect(name?.textContent).toContain('Ana Pérez');
  });

  it('falls back to the email when the profile cannot be loaded', async () => {
    getMe.mockReturnValue(throwError(() => new Error('down')));
    const fixture = await create();
    expect(text(fixture)).toContain('ana@b.pe');
  });

  /** Labels of the side menu links, in order. */
  const menu = (f: ComponentFixture<Shell>) =>
    Array.from((f.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a[href]'))
      .filter(a =>
        a.getAttribute('href')?.startsWith(`/${role() === 'DRIVER' ? 'driver' : 'passenger'}/`),
      )
      .map(a => a.textContent?.replace(/\s+/g, ' ').trim() ?? '');

  it('shows the passenger menu in the suggested order', async () => {
    const fixture = await create();
    const labels = menu(fixture).join(' | ');
    expect(labels).toMatch(
      /Inicio.*Programar viaje.*Mis solicitudes.*Mis reservas.*Tarjetas.*Mis pagos.*Mi cuenta/,
    );
    expect(labels).not.toContain('Documentos');
  });

  it('shows the driver menu in the suggested order', async () => {
    role.set('DRIVER');
    const fixture = await create();
    const labels = menu(fixture).join(' | ');
    expect(labels).toMatch(
      /Inicio.*Mis salidas.*Mis viajes.*Horario habitual.*Documentos.*Vehículos.*Ganancias.*Mi cuenta/,
    );
    expect(labels).not.toContain('Tarjetas');
  });

  it('logs out from the toolbar', async () => {
    const fixture = await create();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Cerrar sesión"]',
    );
    button!.click();
    expect(logout).toHaveBeenCalled();
  });

  it('shows the role and the user initials in the sidebar', async () => {
    const fixture = await create();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.brand-role')?.textContent).toContain('Pasajero');
    expect(el.querySelector('.avatar')?.textContent).toContain('AP');
  });

  it('shows the screen title in the top bar', async () => {
    const fixture = await create();
    const title = (fixture.nativeElement as HTMLElement).querySelector('.topbar-title');
    expect(title?.textContent).toContain('ShareWay');
  });
});
