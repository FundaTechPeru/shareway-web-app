import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormControl, FormGroup} from '@angular/forms';
import {provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {provideAppLocale} from '../../../../testing/locale';
import {NotificationService} from '../../../core/notifications/notification.service';
import {DriverAvailability, DriverGroupProposal} from '../../model/driver-availability.model';
import {DriverAvailabilitiesApiService} from '../../services/driver-availabilities-api.service';
import {DriverOffersPage, departureValidator, sortDepartures} from './driver-offers-page';

const open: DriverAvailability = {
  id: 'av-1',
  driverId: 'd-1',
  operationZone: 'PUEBLO_LIBRE',
  availableDate: '2026-12-02',
  startTime: '07:00',
  endTime: '08:00',
  availableSeats: 3,
  status: 'OPEN',
};

const passenger: DriverGroupProposal = {
  id: 'mp-1',
  groupId: 'av-1',
  requestId: 'r-1',
  originLabel: 'Pueblo Libre (Plaza Bolívar)',
  destinationLabel: 'UPC Monterrico',
  seatsRequested: 2,
  estimatedFare: 8.5,
  estimatedDurationMinutes: 30,
  status: 'PROPOSED',
};

const text = (f: ComponentFixture<unknown>) =>
  ((f.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

describe('departureValidator', () => {
  const now = new Date(2026, 11, 2, 9, 0);
  const validate = (value: Record<string, string>) =>
    departureValidator(
      new FormGroup(
        Object.fromEntries(Object.entries(value).map(([k, v]) => [k, new FormControl(v)])),
      ),
      now,
    );

  it('rejects past dates and windows that end before they start', () => {
    expect(
      validate({availableDate: '2026-12-02', startTime: '07:00', endTime: '08:00'}),
    ).toBeNull();
    expect(validate({availableDate: '2026-12-01', startTime: '07:00', endTime: '08:00'})).toEqual({
      pastDate: true,
    });
    expect(validate({availableDate: '2026-12-03', startTime: '08:00', endTime: '08:00'})).toEqual({
      window: true,
    });
  });
});

describe('sortDepartures', () => {
  it('puts open departures first, soonest first', () => {
    const at = (id: string, status: DriverAvailability['status'], date: string) => ({
      ...open,
      id,
      status,
      availableDate: date,
    });
    const sorted = sortDepartures([
      at('accepted', 'ACCEPTED', '2026-12-01'),
      at('later', 'OPEN', '2026-12-09'),
      at('sooner', 'OPEN', '2026-12-03'),
    ]).map(d => d.id);
    expect(sorted).toEqual(['sooner', 'later', 'accepted']);
  });
});

describe('DriverOffersPage', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let notifications: {success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>};

  async function render() {
    notifications = {success: vi.fn(), error: vi.fn()};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: DriverAvailabilitiesApiService, useValue: api},
        {provide: NotificationService, useValue: notifications},
      ],
    });
    const fixture = TestBed.createComponent(DriverOffersPage);
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    api = {
      list: vi.fn(() => of([open])),
      listProposals: vi.fn(() => of([passenger])),
      create: vi.fn(body => of({...body, id: 'av-2', driverId: 'd-1', status: 'OPEN'})),
      accept: vi.fn(() => of({...open, status: 'ACCEPTED'})),
      reject: vi.fn(() => of({...open, status: 'REJECTED'})),
    };
  });

  it('lists the departures with their group of passengers', async () => {
    const fixture = await render();
    expect(api['listProposals']).toHaveBeenCalledWith('av-1');
    expect(text(fixture)).toContain('Pueblo Libre');
    expect(text(fixture)).toContain('07:00–08:00 · 3 asientos');
    expect(text(fixture)).toContain('Abierta');
    expect(text(fixture)).toContain('UPC Monterrico');
    expect(text(fixture)).toContain('2 de 3 asientos');
    expect(text(fixture)).toContain('horario habitual');
  });

  it('publishes a departure', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;
    page.form.setValue({
      operationZone: 'SAN_ISIDRO',
      availableDate: '2099-01-05',
      startTime: '18:00',
      endTime: '19:00',
      availableSeats: 4,
    });
    page.publish();
    await fixture.whenStable();
    expect(api['create']).toHaveBeenCalledWith({
      operationZone: 'SAN_ISIDRO',
      availableDate: '2099-01-05',
      startTime: '18:00',
      endTime: '19:00',
      availableSeats: 4,
    });
    expect(notifications.success).toHaveBeenCalled();
    expect(text(fixture)).toContain('San Isidro');
  });

  it('does not publish an invalid form', async () => {
    const fixture = await render();
    fixture.componentInstance.publish();
    expect(api['create']).not.toHaveBeenCalled();
  });

  it('accepts a group', async () => {
    const fixture = await render();
    fixture.componentInstance.accept(open);
    await fixture.whenStable();
    expect(api['accept']).toHaveBeenCalledWith('av-1');
    expect(text(fixture)).toContain('Aceptada');
    expect(text(fixture)).toContain('Ver en Mis viajes');
  });

  it('rejects a group after confirming', async () => {
    const fixture = await render();
    const buttons = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    buttons()
      .find(b => b.textContent?.trim() === 'Rechazar')!
      .click();
    await fixture.whenStable();
    expect(text(fixture)).toContain('¿Rechazar este grupo?');
    buttons()
      .find(b => b.textContent?.includes('Sí, rechazar'))!
      .click();
    await fixture.whenStable();
    expect(api['reject']).toHaveBeenCalledWith('av-1');
    expect(text(fixture)).toContain('Rechazada');
  });

  it('cannot accept an empty group', async () => {
    api['listProposals'].mockReturnValue(of([]));
    const fixture = await render();
    expect(text(fixture)).toContain('Aún no hay pasajeros en este grupo.');
    const accept = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(b => b.textContent?.includes('Aceptar'));
    expect(accept?.disabled).toBe(true);
  });

  it('shows an error state when the departures cannot be loaded', async () => {
    api['list'].mockReturnValue(throwError(() => new Error('down')));
    const fixture = await render();
    expect(text(fixture)).toContain('No se pudieron cargar tus salidas.');
  });
});
