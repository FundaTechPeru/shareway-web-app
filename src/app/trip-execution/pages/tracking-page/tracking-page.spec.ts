import {HttpErrorResponse} from '@angular/common/http';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {provideAppLocale} from '../../../../testing/locale';
import {PublicTracking} from '../../model/tracking.model';
import {TrackingApiService, toPublicTracking} from '../../services/tracking-api.service';
import {TRACKING_REFRESH_MS, TrackingPage, errorView} from './tracking-page';

const live: PublicTracking = toPublicTracking({
  estado: 'EN_CURSO',
  conductor: {nombre: 'Rosa', placa: 'ABC-123', vehiculo: 'Toyota Yaris gris'},
  ruta: {
    origen: 'Lince',
    destino: 'San Isidro',
    salidaProgramada: '2026-12-02T07:10:00-05:00',
    puntos: ['Av. Arequipa 2450'],
  },
  ultimaActualizacion: new Date(Date.now() - 3 * 60_000).toISOString(),
});

const alert: PublicTracking = {
  ...live,
  status: 'ALERT',
  alert: {type: 'PANICO', createdAt: '2026-12-02T07:25:00-05:00', attended: false},
};

const text = (f: ComponentFixture<unknown>) =>
  ((f.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

describe('TrackingPage', () => {
  let get: ReturnType<typeof vi.fn>;

  /** With fake timers `whenStable` never settles, so change detection runs synchronously. */
  async function render(fakeTimers = false) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: TrackingApiService, useValue: {get}},
        {provide: TRACKING_REFRESH_MS, useValue: 30_000},
      ],
    });
    const fixture = TestBed.createComponent(TrackingPage);
    fixture.componentRef.setInput('token', 'tok-1');
    if (fakeTimers) {
      fixture.detectChanges();
    } else {
      await fixture.whenStable();
    }
    return fixture;
  }

  afterEach(() => vi.useRealTimers());

  it('shows the trip in progress with driver, vehicle, route and last update', async () => {
    get = vi.fn(() => of(live));
    const fixture = await render();
    expect(get).toHaveBeenCalledWith('tok-1');
    expect(text(fixture)).toContain('Viaje en curso');
    expect(text(fixture)).toContain('Rosa');
    expect(text(fixture)).toContain('Toyota Yaris gris · ABC-123');
    expect(text(fixture)).toContain('Lince');
    expect(text(fixture)).toContain('Av. Arequipa 2450');
    expect(text(fixture)).toContain('Última actualización hace 3 min');
    expect(text(fixture)).toContain('¿Qué es ShareWay?');
    expect(el(fixture).querySelector('[data-testid=alert]')).toBeNull();
    expect(el(fixture).querySelector('[data-testid=call-police]')?.getAttribute('href')).toBe(
      'tel:105',
    );
  });

  it('shows the red alert banner with type, time and whether it was attended', async () => {
    get = vi.fn(() => of(alert));
    const fixture = await render();
    const banner = el(fixture).querySelector('[data-testid=alert]');
    expect(banner?.textContent).toContain('Se envió una alerta de emergencia');
    expect(banner?.textContent).toContain('Botón de pánico');
    expect(banner?.textContent).toContain('aún no la ha atendido');
  });

  it('shows the EME-03 state for an expired link (410) and for a finished trip', async () => {
    get = vi.fn(() => throwError(() => new HttpErrorResponse({status: 410})));
    const expired = await render();
    expect(text(expired)).toContain('Este enlace ya no está disponible');
    expect(text(expired)).toContain('El seguimiento venció o fue desactivado.');

    TestBed.resetTestingModule();
    get = vi.fn(() => of({...live, status: 'FINISHED'}));
    const finished = await render();
    expect(text(finished)).toContain('El viaje terminó');
    expect(text(finished)).toContain('ShareWay ya no comparte su ubicación');
  });

  it('refreshes every 30 s while the trip is in progress and stops when it ends', async () => {
    vi.useFakeTimers();
    get = vi
      .fn()
      .mockReturnValueOnce(of(live))
      .mockReturnValueOnce(of(alert))
      .mockReturnValue(of({...live, status: 'FINISHED'}));
    const fixture = await render(true);
    expect(get).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    fixture.detectChanges();
    expect(get).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('Se envió una alerta de emergencia');

    await vi.advanceTimersByTimeAsync(30_000);
    fixture.detectChanges();
    expect(get).toHaveBeenCalledTimes(3);
    expect(text(fixture)).toContain('Este enlace ya no está disponible');

    await vi.advanceTimersByTimeAsync(90_000);
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('keeps the data on screen when a refresh fails', async () => {
    vi.useFakeTimers();
    get = vi
      .fn()
      .mockReturnValueOnce(of(live))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 0})))
      .mockReturnValue(of(live));
    const fixture = await render(true);
    await vi.advanceTimersByTimeAsync(30_000);
    fixture.detectChanges();
    expect(text(fixture)).toContain('Rosa');
    expect(text(fixture)).toContain('No pudimos actualizar los datos');
  });

  it('maps errors to the not found and error states', () => {
    expect(errorView(new HttpErrorResponse({status: 404}))).toEqual({kind: 'notFound'});
    expect(errorView(new HttpErrorResponse({status: 410}))).toEqual({
      kind: 'expired',
      tracking: null,
    });
    expect(errorView(new Error('x'))).toEqual({kind: 'error'});
  });

  it('offers to retry when the first load fails', async () => {
    get = vi.fn(() => throwError(() => new HttpErrorResponse({status: 503})));
    const fixture = await render();
    expect(text(fixture)).toContain('No se pudo cargar el seguimiento.');
    expect(text(fixture)).toContain('Llamar al 105 (Policía)');
  });
});
