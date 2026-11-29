import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {provideAppLocale} from '../../../testing/locale';
import {DriverAvailabilitiesApiService} from '../../trip-planning/services/driver-availabilities-api.service';
import {Trip} from '../model/trip.model';
import {TripExecutionApiService} from '../services/trip-execution-api.service';
import {TripPage} from './trip-page/trip-page';
import {TripsPage, groupUpcoming, sortHistory} from './trips-page/trips-page';

const baseTrip: Trip = {
  id: 't-1',
  groupId: 'g-1',
  driverId: 'driver-1',
  vehicleId: 'v-1',
  status: 'SCHEDULED',
  rawStatus: 'PROGRAMADO',
  startedAt: null,
  finishedAt: null,
  boardings: [
    {
      bookingId: 'booking-a',
      passengerId: 'p-1',
      boarded: true,
      boardedAt: '2026-12-02T07:05:00-05:00',
      failedAttempts: 0,
      locked: false,
    },
    {
      bookingId: 'booking-b',
      passengerId: 'p-2',
      boarded: false,
      boardedAt: null,
      failedAttempts: 3,
      locked: true,
    },
  ],
  route: {
    scheduledDeparture: '2026-12-02T07:10:00-05:00',
    origin: 'Lince',
    destination: 'San Isidro',
    stops: [{label: 'Av. Arequipa 2450', lat: null, lng: null}],
  },
};

const text = (f: ComponentFixture<unknown>) =>
  ((f.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

describe('TripPage', () => {
  let get: ReturnType<typeof vi.fn>;

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: TripExecutionApiService, useValue: {get}},
      ],
    });
    const fixture = TestBed.createComponent(TripPage);
    fixture.componentRef.setInput('id', 't-1');
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    get = vi.fn(() => of(baseTrip));
  });

  it('shows the trip read only with the mobile app notice', async () => {
    const fixture = await render();
    expect(get).toHaveBeenCalledWith('t-1');
    expect(text(fixture)).toContain('El viaje se opera desde la app móvil de ShareWay');
    expect(text(fixture)).toContain('Lince → San Isidro');
    expect(text(fixture)).toContain('Programado');
    expect(text(fixture)).toContain('Av. Arequipa 2450');
    expect(text(fixture)).toContain('1 de 2 pasajeros');
    expect(text(fixture)).toContain('Bloqueado');
  });

  it('has no trip operations', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('input')).toBeNull();
    for (const action of ['Iniciar viaje', 'Finalizar viaje', 'Cancelar viaje', 'Validar']) {
      expect(text(fixture)).not.toContain(action);
    }
  });

  it('shows an error state when the trip cannot be loaded', async () => {
    get.mockReturnValue(throwError(() => new Error('404')));
    const fixture = await render();
    expect(text(fixture)).toContain('No se pudo cargar el viaje.');
  });
});

describe('TripsPage', () => {
  async function render(trips: Trip[], openOffers = 2) {
    const availabilities = Array.from({length: openOffers}, (_, i) => ({
      id: `a-${i}`,
      status: 'OPEN',
    }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: TripExecutionApiService, useValue: {listMine: vi.fn(() => of(trips))}},
        {
          provide: DriverAvailabilitiesApiService,
          useValue: {list: vi.fn(() => of([...availabilities, {id: 'x', status: 'ACCEPTED'}]))},
        },
      ],
    });
    const fixture = TestBed.createComponent(TripsPage);
    await fixture.whenStable();
    return fixture;
  }

  it('lists the upcoming trips as CON-09 cards and links to the detail', async () => {
    const fixture = await render([baseTrip]);
    expect(text(fixture)).toContain('Lince → San Isidro');
    expect(text(fixture)).toContain('2 pasajeros');
    const link = (fixture.nativeElement as HTMLElement).querySelector('a[data-id="t-1"]');
    expect(link?.getAttribute('href')).toBe('/t-1');
    expect(text(fixture)).not.toContain('Abrir un viaje');
  });

  it('shows the empty agenda and the open departures', async () => {
    const fixture = await render([]);
    expect(text(fixture)).toContain('Tu agenda está vacía');
    expect(text(fixture)).toContain('Tienes 2 salidas abiertas');
    expect(text(fixture)).not.toContain('Disponible próximamente');
  });

  it('groups upcoming trips by week', () => {
    const now = new Date(2026, 11, 2, 9, 0); // Wednesday
    const at = (id: string, date: string | null): Trip => ({
      ...baseTrip,
      id,
      route: {...baseTrip.route!, scheduledDeparture: date},
    });
    const groups = groupUpcoming(
      [
        at('later', '2026-12-20T07:00:00'),
        at('next', '2026-12-08T07:00:00'),
        at('friday', '2026-12-04T07:00:00'),
        at('today', '2026-12-02T07:00:00'),
        at('none', null),
      ],
      now,
    );
    expect(groups.map(g => [g.title, g.trips.map(t => t.id)])).toEqual([
      ['Esta semana', ['today', 'friday']],
      ['La próxima semana', ['next']],
      ['Más adelante', ['later']],
      ['Sin fecha programada', ['none']],
    ]);
  });

  it('sorts the history latest first', () => {
    const done = (id: string, finishedAt: string): Trip => ({
      ...baseTrip,
      id,
      status: 'COMPLETED',
      finishedAt,
    });
    const sorted = sortHistory([
      done('old', '2026-11-01T08:00:00Z'),
      done('new', '2026-11-20T08:00:00Z'),
    ]);
    expect(sorted.map(t => t.id)).toEqual(['new', 'old']);
  });
});
