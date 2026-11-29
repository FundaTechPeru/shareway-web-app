import {HttpErrorResponse, provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {environment} from '../../../environments/environment';
import {PUBLIC_REQUEST} from '../../core/http/auth.interceptor';
import {SILENT_STATUSES} from '../../core/http/error.interceptor';
import {PublicTracking, alertTypeLabel, toTrackingView, updatedAgo} from '../model/tracking.model';
import {TrackingApiService, simulatedTracking, toPublicTracking} from './tracking-api.service';

describe('TrackingApiService', () => {
  const url = `${environment.apiBaseUrl}/public/tracking`;
  let http: HttpTestingController;
  let service: TrackingApiService;

  const dto = {
    estado: 'ALERTA',
    alerta: {tipo: 'PANICO', creadaEn: '2026-12-02T07:25:00-05:00', atendida: true},
    conductor: {nombre: 'Rosa', placa: 'ABC-123', vehiculo: 'Toyota Yaris gris'},
    ruta: {
      origen: 'Lince',
      destino: 'San Isidro',
      salidaProgramada: '2026-12-02T07:10:00-05:00',
      puntos: ['Av. Arequipa 2450'],
    },
    ultimaActualizacion: '2026-12-02T07:30:00-05:00',
    expiraEn: '2026-12-02T10:00:00-05:00',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(TrackingApiService);
  });

  afterEach(() => http.verify());

  it('gets the public tracking without the session and maps it to English', () => {
    let tracking: PublicTracking | undefined;
    service.get('tok/en').subscribe(t => (tracking = t));
    const req = http.expectOne(`${url}/tok%2Fen`);
    expect(req.request.context.get(PUBLIC_REQUEST)).toBe(true);
    expect(req.request.context.get(SILENT_STATUSES)).toEqual([401, 404, 410]);
    req.flush(dto);
    expect(tracking).toEqual({
      status: 'ALERT',
      alert: {type: 'PANICO', createdAt: '2026-12-02T07:25:00-05:00', attended: true},
      driver: {name: 'Rosa', plate: 'ABC-123', vehicle: 'Toyota Yaris gris'},
      route: {
        origin: 'Lince',
        destination: 'San Isidro',
        scheduledDeparture: '2026-12-02T07:10:00-05:00',
        stops: [{label: 'Av. Arequipa 2450', lat: null, lng: null}],
      },
      lastUpdatedAt: '2026-12-02T07:30:00-05:00',
      expiresAt: '2026-12-02T10:00:00-05:00',
    });
  });

  it('passes 410 through to the page', () => {
    let status = 0;
    service.get('old').subscribe({error: (e: HttpErrorResponse) => (status = e.status)});
    http.expectOne(`${url}/old`).flush(null, {status: 410, statusText: 'Gone'});
    expect(status).toBe(410);
  });

  it('answers simulated demo tokens outside production without calling the backend', () => {
    let live: PublicTracking | undefined;
    service.get('demo-en-curso').subscribe(t => (live = t));
    expect(live?.status).toBe('IN_PROGRESS');

    let expired = 0;
    service.get('demo-vencido').subscribe({error: (e: HttpErrorResponse) => (expired = e.status)});
    expect(expired).toBe(410);
    http.expectNone(() => true);
  });

  it('tolerates missing fields and unknown states', () => {
    const t = toPublicTracking({estado: 'OTRO'});
    expect(t.status).toBe('UNKNOWN');
    expect(t.driver).toEqual({name: '', plate: '', vehicle: ''});
    expect(t.route.stops).toEqual([]);
    expect(simulatedTracking('demo-alerta')?.alerta?.atendida).toBe(false);
    expect(simulatedTracking('other')).toBeNull();
  });
});

describe('tracking model', () => {
  const tracking = toPublicTracking({estado: 'EN_CURSO'});

  it('maps the state to the three views of the mobile app', () => {
    expect(toTrackingView(tracking).kind).toBe('live');
    expect(toTrackingView({...tracking, status: 'ALERT'}).kind).toBe('alertSent');
    expect(toTrackingView({...tracking, status: 'FINISHED'}).kind).toBe('expired');
  });

  it('describes the last update', () => {
    const now = new Date('2026-12-02T12:30:00Z').getTime();
    expect(updatedAgo('2026-12-02T12:29:40Z', now)).toBe('hace menos de 1 min');
    expect(updatedAgo('2026-12-02T12:25:00Z', now)).toBe('hace 5 min');
    expect(updatedAgo('2026-12-02T10:00:00Z', now)).toBe('hace 2 h');
    expect(updatedAgo(null, now)).toBe('sin datos');
  });

  it('labels alert types', () => {
    expect(alertTypeLabel('PANICO')).toBe('Botón de pánico');
    expect(alertTypeLabel('ROBO_EN_CURSO')).toBe('Robo en curso');
  });
});
