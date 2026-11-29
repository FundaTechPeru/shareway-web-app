import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {environment} from '../../../environments/environment';
import {Trip} from '../model/trip.model';
import {
  TripExecutionApiService,
  toRouteStop,
  toTripRoute,
  toTripStatus,
} from './trip-execution-api.service';

describe('TripExecutionApiService', () => {
  const url = `${environment.apiBaseUrl}/trips`;
  let http: HttpTestingController;
  let service: TripExecutionApiService;

  const viaje = {
    id: 't-1',
    grupoId: 'g-1',
    conductorId: 'd-1',
    vehiculoId: 'v-1',
    estado: 'PROGRAMADO',
    inicioReal: null,
    finReal: null,
    abordajes: [
      {
        reservaId: 'b-1',
        pasajeroId: 'p-1',
        abordo: false,
        abordadoEn: null,
        intentosFallidos: 1,
        bloqueado: false,
      },
    ],
    ruta: {
      salidaProgramada: '2026-12-02T07:10:00-05:00',
      origen: 'Pueblo Libre',
      destino: 'San Isidro',
      puntos: [{nombre: 'Av. Brasil 1200', lat: -12.07, lng: -77.05}],
    },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(TripExecutionApiService);
  });

  afterEach(() => http.verify());

  it('maps the Spanish trip to the English model', () => {
    let trip: Trip | undefined;
    service.get('t-1').subscribe(t => (trip = t));
    http.expectOne(`${url}/t-1`).flush(viaje);
    expect(trip).toEqual({
      id: 't-1',
      groupId: 'g-1',
      driverId: 'd-1',
      vehicleId: 'v-1',
      status: 'SCHEDULED',
      rawStatus: 'PROGRAMADO',
      startedAt: null,
      finishedAt: null,
      boardings: [
        {
          bookingId: 'b-1',
          passengerId: 'p-1',
          boarded: false,
          boardedAt: null,
          failedAttempts: 1,
          locked: false,
        },
      ],
      route: {
        scheduledDeparture: '2026-12-02T07:10:00-05:00',
        origin: 'Pueblo Libre',
        destination: 'San Isidro',
        stops: [{label: 'Av. Brasil 1200', lat: -12.07, lng: -77.05}],
      },
    });
  });

  it('lists the driver trips from /trips/mine', () => {
    let trips: Trip[] = [];
    service.listMine().subscribe(t => (trips = t));
    const req = http.expectOne(`${url}/mine`);
    expect(req.request.method).toBe('GET');
    req.flush([{...viaje, ruta: null, vehiculoId: undefined}]);
    expect(trips[0].route).toBeNull();
    expect(trips[0].vehicleId).toBeNull();
  });

  it('maps known statuses', () => {
    expect(toTripStatus('EN_CURSO')).toBe('IN_PROGRESS');
    expect(toTripStatus('finalizado')).toBe('COMPLETED');
    expect(toTripStatus('OTRO')).toBe('UNKNOWN');
  });

  it('accepts route points as text or objects', () => {
    expect(toRouteStop('Óvalo Gutiérrez')).toEqual({
      label: 'Óvalo Gutiérrez',
      lat: null,
      lng: null,
    });
    expect(toRouteStop({direccion: 'Jr. Huiracocha 1500', latitud: -12.1, longitud: -77})).toEqual({
      label: 'Jr. Huiracocha 1500',
      lat: -12.1,
      lng: -77,
    });
    expect(toTripRoute({origen: {nombre: 'A'}, destino: 'B', puntos: [{}]})).toEqual({
      scheduledDeparture: null,
      origin: 'A',
      destination: 'B',
      stops: [],
    });
    expect(toTripRoute(undefined)).toBeNull();
  });
});
