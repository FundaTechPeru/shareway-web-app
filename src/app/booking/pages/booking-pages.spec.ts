import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Router, provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {provideAppLocale} from '../../../testing/locale';
import {NotificationService} from '../../core/notifications/notification.service';
import {PaymentMethodsApiService} from '../../payments/services/payment-methods-api.service';
import {TripRequest} from '../../trip-planning/model/trip-request.model';
import {TripPlanningApiService} from '../../trip-planning/services/trip-planning-api.service';
import {Booking} from '../model/booking.model';
import {BookingApiService} from '../services/booking-api.service';
import {BookingPage} from './booking-page/booking-page';
import {BookingRow, BookingsPage, sortBookingRows} from './bookings-page/bookings-page';
import {NewBookingPage} from './new-booking-page/new-booking-page';

const text = (f: ComponentFixture<unknown>) =>
  ((f.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

const booking: Booking = {
  bookingId: 'b-1',
  groupId: 'g-1',
  requestId: 'r-1',
  status: 'CONFIRMED',
  estimatedAmount: 7.5,
  currency: 'PEN',
  boardingPin: '4821',
  qrToken: 'qr-token-abc',
};

const request: TripRequest = {
  id: 'r-1',
  passengerId: 'u-1',
  originLabel: 'Pueblo Libre',
  destinationLabel: 'San Isidro',
  operationZone: 'PUEBLO_LIBRE',
  travelDate: '2026-12-02',
  earliestDeparture: '07:00',
  latestDeparture: '07:30',
  seatsRequested: 1,
  status: 'CONFIRMED',
  createdAt: '2026-11-29T10:00:00Z',
};

const card = {id: 'pm-1', brand: 'VISA', last4: '4242', expMonth: 5, expYear: 2030};

describe('NewBookingPage', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let cards: {list: ReturnType<typeof vi.fn>};
  let navigate: ReturnType<typeof vi.spyOn>;

  async function render(query: {requestId?: string; groupId?: string}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: BookingApiService, useValue: api},
        {provide: PaymentMethodsApiService, useValue: cards},
        {provide: NotificationService, useValue: {success: vi.fn(), error: vi.fn()}},
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NewBookingPage);
    for (const [key, value] of Object.entries(query)) {
      fixture.componentRef.setInput(key, value);
    }
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    api = {
      estimateFare: vi.fn(() => of({amount: 7.5, currency: 'PEN', ruleVersion: 2})),
      create: vi.fn(() => of({...booking, status: 'REQUESTED'})),
    };
    cards = {list: vi.fn(() => of([card]))};
  });

  it('asks to pick a proposal when the group is missing', async () => {
    const fixture = await render({requestId: 'r-1'});
    expect(text(fixture)).toContain('Elige una propuesta para reservar');
    expect(text(fixture)).not.toContain('Disponible próximamente');
    expect(api['estimateFare']).not.toHaveBeenCalled();
    fixture.componentInstance.reserve();
    expect(api['create']).not.toHaveBeenCalled();
  });

  it('shows the fare and the cards, and books with the latest card by default', async () => {
    const fixture = await render({requestId: 'r-1', groupId: 'g-1'});
    expect(api['estimateFare']).toHaveBeenCalledWith('g-1');
    expect(text(fixture)).toContain('S/ 7.50');
    expect(text(fixture)).toContain('Visa •••• 4242');
    expect(text(fixture)).toContain('Usar mi última tarjeta activa');

    fixture.componentInstance.reserve();
    const [body, key] = api['create'].mock.calls[0];
    expect(body).toEqual({requestId: 'r-1', groupId: 'g-1'});
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(navigate).toHaveBeenCalledWith(['/passenger/bookings', 'b-1']);
  });

  it('sends the chosen card', async () => {
    const fixture = await render({requestId: 'r-1', groupId: 'g-1'});
    fixture.componentInstance.card.setValue('pm-1');
    fixture.componentInstance.reserve();
    expect(api['create'].mock.calls[0][0]).toEqual({
      requestId: 'r-1',
      groupId: 'g-1',
      paymentMethodId: 'pm-1',
    });
  });

  it('does not book when the passenger has no cards', async () => {
    cards.list.mockReturnValue(of([]));
    const fixture = await render({requestId: 'r-1', groupId: 'g-1'});
    expect(text(fixture)).toContain('No tienes tarjetas registradas');
    fixture.componentInstance.reserve();
    expect(api['create']).not.toHaveBeenCalled();
  });

  it('reuses the same idempotency key when retrying after an error', async () => {
    api['create'].mockReturnValueOnce(throwError(() => new Error('503')));
    const fixture = await render({requestId: 'r-1', groupId: 'g-1'});

    fixture.componentInstance.reserve();
    fixture.componentInstance.reserve();

    const keys = api['create'].mock.calls.map(call => call[1]);
    expect(keys.length).toBe(2);
    expect(keys[0]).toBe(keys[1]);
  });
});

describe('BookingPage', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: BookingApiService, useValue: api},
        {provide: NotificationService, useValue: {success: vi.fn(), error: vi.fn()}},
      ],
    });
    const fixture = TestBed.createComponent(BookingPage);
    fixture.componentRef.setInput('id', 'b-1');
    await fixture.whenStable();
    return fixture;
  }

  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

  beforeEach(() => {
    api = {
      get: vi.fn(() => of(booking)),
      cancel: vi.fn(() =>
        of({bookingId: 'b-1', status: 'CANCELLED', penaltyAmount: 2.5, currency: 'PEN'}),
      ),
    };
  });

  it('shows the status, the amount and the boarding PIN and QR when confirmed', async () => {
    const fixture = await render();
    expect(api['get']).toHaveBeenCalledWith('b-1');
    expect(text(fixture)).toContain('Confirmada');
    const amount = el(fixture).querySelector('[data-testid=amount]')?.textContent ?? '';
    expect(amount.replace(/\s+/g, ' ')).toContain('S/ 7.50');
    expect(el(fixture).querySelector('[data-testid=pin]')?.textContent).toContain('4821');
    expect(el(fixture).querySelector('app-qr-code svg')).not.toBeNull();
    expect(text(fixture)).toContain('Muéstralo al conductor desde la app o en pantalla');
    expect(text(fixture)).toContain('Cancelar reserva');
  });

  it('hides the boarding codes until the booking is confirmed', async () => {
    api['get'].mockReturnValue(
      of({...booking, status: 'GROUPED', boardingPin: null, qrToken: null}),
    );
    const fixture = await render();
    expect(el(fixture).querySelector('[data-testid=boarding]')).toBeNull();
  });

  it('cancels and shows the penalty', async () => {
    const fixture = await render();
    fixture.componentInstance.cancel();
    await fixture.whenStable();
    expect(api['cancel']).toHaveBeenCalledWith('b-1');
    expect(text(fixture)).toContain('Cancelada');
    expect(text(fixture)).toContain('penalidad de S/ 2.50');
    expect(text(fixture)).not.toContain('Cancelar reserva');
    expect(el(fixture).querySelector('[data-testid=boarding]')).toBeNull();
  });

  it('does not offer cancelling once the trip started', async () => {
    api['get'].mockReturnValue(of({...booking, status: 'IN_PROGRESS'}));
    const fixture = await render();
    expect(text(fixture)).not.toContain('Cancelar reserva');
  });
});

describe('BookingsPage', () => {
  async function render(list: ReturnType<typeof vi.fn>, requests: ReturnType<typeof vi.fn>) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideAppLocale(),
        {provide: BookingApiService, useValue: {list}},
        {provide: TripPlanningApiService, useValue: {list: requests}},
      ],
    });
    const fixture = TestBed.createComponent(BookingsPage);
    await fixture.whenStable();
    return fixture;
  }

  it('lists the bookings with the route of their trip request', async () => {
    const fixture = await render(
      vi.fn(() => of([booking])),
      vi.fn(() => of([request])),
    );
    expect(text(fixture)).toContain('Pueblo Libre → San Isidro');
    expect(text(fixture)).toContain('Confirmada');
    expect(text(fixture)).toContain('S/ 7.50');
    const link = (fixture.nativeElement as HTMLElement).querySelector('a[data-id="b-1"]');
    expect(link?.getAttribute('href')).toBe('/b-1');
  });

  it('still lists the bookings when the trip requests fail', async () => {
    const fixture = await render(
      vi.fn(() => of([booking])),
      vi.fn(() => throwError(() => new Error('down'))),
    );
    expect(text(fixture)).toContain('Reserva b-1');
  });

  it('shows the empty and error states', async () => {
    const empty = await render(
      vi.fn(() => of([])),
      vi.fn(() => of([])),
    );
    expect(text(empty)).toContain('Aún no tienes reservas.');

    TestBed.resetTestingModule();
    const failed = await render(
      vi.fn(() => throwError(() => new Error('down'))),
      vi.fn(() => of([])),
    );
    expect(text(failed)).toContain('No se pudieron cargar tus reservas.');
  });

  it('sorts active bookings first by trip date and finished ones last', () => {
    const row = (id: string, status: Booking['status'], date: string | null): BookingRow => ({
      booking: {...booking, bookingId: id, status},
      request: date ? {...request, travelDate: date} : null,
    });
    const sorted = sortBookingRows([
      row('done-old', 'COMPLETED', '2026-11-01'),
      row('later', 'CONFIRMED', '2026-12-10'),
      row('unknown', 'REQUESTED', null),
      row('sooner', 'GROUPED', '2026-12-02'),
      row('done-new', 'CANCELLED', '2026-11-20'),
    ]).map(r => r.booking.bookingId);
    expect(sorted).toEqual(['sooner', 'later', 'unknown', 'done-new', 'done-old']);
  });
});
