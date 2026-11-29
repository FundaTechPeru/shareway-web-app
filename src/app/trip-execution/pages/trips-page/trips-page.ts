import {DatePipe, NgTemplateOutlet} from '@angular/common';
import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {MatTabsModule} from '@angular/material/tabs';
import {RouterLink} from '@angular/router';
import {catchError, of} from 'rxjs';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {NoticeBanner} from '../../../shared/components/notice-banner/notice-banner';
import {StatusChip, StatusTone} from '../../../shared/components/status-chip/status-chip';
import {DriverAvailabilitiesApiService} from '../../../trip-planning/services/driver-availabilities-api.service';
import {TRIP_STATUS_LABELS, TRIP_STATUS_TONES, Trip, isUpcoming} from '../../model/trip.model';
import {TripExecutionApiService} from '../../services/trip-execution-api.service';

export interface TripGroup {
  title: string;
  trips: Trip[];
}

const DAY_MS = 86_400_000;

/** Local midnight of the Monday of the date's week. */
function weekStart(date: Date): number {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (day.getDay() + 6) % 7;
  return day.getTime() - offset * DAY_MS;
}

function departureTime(trip: Trip): number | null {
  const iso = trip.route?.scheduledDeparture;
  const time = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(time) ? null : time;
}

/** Upcoming trips grouped as in CON-09: this week, next week, later, no date. */
export function groupUpcoming(trips: Trip[], now = new Date()): TripGroup[] {
  const thisWeek = weekStart(now);
  const groups: TripGroup[] = [
    {title: 'Esta semana', trips: []},
    {title: 'La próxima semana', trips: []},
    {title: 'Más adelante', trips: []},
    {title: 'Sin fecha programada', trips: []},
  ];
  const sorted = [...trips].sort(
    (a, b) => (departureTime(a) ?? Infinity) - (departureTime(b) ?? Infinity),
  );
  for (const trip of sorted) {
    const time = departureTime(trip);
    if (time === null) {
      groups[3].trips.push(trip);
      continue;
    }
    const weeks = Math.round((weekStart(new Date(time)) - thisWeek) / (7 * DAY_MS));
    groups[weeks <= 0 ? 0 : weeks === 1 ? 1 : 2].trips.push(trip);
  }
  return groups.filter(g => g.trips.length > 0);
}

/** Finished and cancelled trips, latest first. */
export function sortHistory(trips: Trip[]): Trip[] {
  const time = (t: Trip) =>
    new Date(t.finishedAt ?? t.startedAt ?? t.route?.scheduledDeparture ?? 0).getTime() || 0;
  return [...trips].sort((a, b) => time(b) - time(a));
}

/** "Mis viajes" of the driver (CON-09), from GET /trips/mine. Read only. */
@Component({
  selector: 'app-trips-page',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatTabsModule,
    ButtonVariantDirective,
    Card,
    EmptyState,
    NoticeBanner,
    StatusChip,
  ],
  templateUrl: './trips-page.html',
  styleUrl: './trips-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripsPage implements OnInit {
  private readonly api = inject(TripExecutionApiService);
  private readonly availabilities = inject(DriverAvailabilitiesApiService);

  protected readonly trips = signal<Trip[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  /** Published departures still open (null if they could not be loaded). */
  protected readonly openOffers = signal<number | null>(null);

  protected readonly upcoming = computed(() => groupUpcoming(this.trips().filter(isUpcoming)));
  protected readonly history = computed(() =>
    sortHistory(this.trips().filter(t => !isUpcoming(t))),
  );

  ngOnInit(): void {
    this.load();
    this.availabilities
      .list()
      .pipe(catchError(() => of(null)))
      .subscribe(list =>
        this.openOffers.set(list?.filter(a => a.status === 'OPEN').length ?? null),
      );
  }

  protected statusLabel(trip: Trip): string {
    return trip.status === 'UNKNOWN' ? trip.rawStatus : TRIP_STATUS_LABELS[trip.status];
  }

  protected statusTone(trip: Trip): StatusTone {
    return TRIP_STATUS_TONES[trip.status];
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.api.listMine().subscribe({
      next: trips => {
        this.trips.set(trips);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }
}
