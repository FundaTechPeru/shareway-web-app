import {CurrencyPipe, DatePipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {RouterLink} from '@angular/router';
import {catchError, forkJoin, of} from 'rxjs';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {StatusChip} from '../../../shared/components/status-chip/status-chip';
import {TripRequest} from '../../../trip-planning/model/trip-request.model';
import {TripPlanningApiService} from '../../../trip-planning/services/trip-planning-api.service';
import {
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_TONES,
  Booking,
  BookingStatus,
} from '../../model/booking.model';
import {BookingApiService} from '../../services/booking-api.service';

/** A booking with the trip request it belongs to (when it could be loaded). */
export interface BookingRow {
  booking: Booking;
  request: TripRequest | null;
}

const FINISHED: readonly BookingStatus[] = ['COMPLETED', 'CANCELLED'];

/**
 * Active bookings first, soonest trip first; then the finished ones, latest
 * first. Bookings without a known trip date go last in their block.
 */
export function sortBookingRows(rows: BookingRow[]): BookingRow[] {
  const key = (row: BookingRow) =>
    row.request ? `${row.request.travelDate}${row.request.earliestDeparture}` : '';
  return [...rows].sort((a, b) => {
    const aDone = FINISHED.includes(a.booking.status);
    const bDone = FINISHED.includes(b.booking.status);
    if (aDone !== bDone) {
      return aDone ? 1 : -1;
    }
    const [ka, kb] = [key(a), key(b)];
    if (!ka || !kb) {
      return ka ? -1 : kb ? 1 : 0;
    }
    return aDone ? kb.localeCompare(ka) : ka.localeCompare(kb);
  });
}

/** "Mis reservas": the passenger's bookings (GET /bookings). */
@Component({
  selector: 'app-bookings-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    ButtonVariantDirective,
    Card,
    EmptyState,
    StatusChip,
  ],
  templateUrl: './bookings-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookingsPage implements OnInit {
  private readonly api = inject(BookingApiService);
  private readonly tripPlanning = inject(TripPlanningApiService);

  protected readonly rows = signal<BookingRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly labels = BOOKING_STATUS_LABELS;
  protected readonly tones = BOOKING_STATUS_TONES;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    forkJoin({
      bookings: this.api.list(),
      // The route and date come from the trip request; the list still works without them.
      requests: this.tripPlanning.list().pipe(catchError(() => of([] as TripRequest[]))),
    }).subscribe({
      next: ({bookings, requests}) => {
        const byId = new Map(requests.map(r => [r.id, r]));
        this.rows.set(
          sortBookingRows(
            bookings.map(booking => ({booking, request: byId.get(booking.requestId) ?? null})),
          ),
        );
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }
}
