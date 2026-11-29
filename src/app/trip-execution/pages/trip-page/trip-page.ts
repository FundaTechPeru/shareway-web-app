import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {RouterLink} from '@angular/router';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {NoticeBanner} from '../../../shared/components/notice-banner/notice-banner';
import {RouteStops} from '../../../shared/components/route-stops/route-stops';
import {StatusChip} from '../../../shared/components/status-chip/status-chip';
import {RouteStop, TRIP_STATUS_LABELS, TRIP_STATUS_TONES, Trip} from '../../model/trip.model';
import {TripExecutionApiService} from '../../services/trip-execution-api.service';

/**
 * A driver's trip, read only: status, schedule, route and stops, and the
 * passengers with their boarding. The trip is operated from the mobile app.
 */
@Component({
  selector: 'app-trip-page',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    ButtonVariantDirective,
    Card,
    EmptyState,
    NoticeBanner,
    RouteStops,
    StatusChip,
  ],
  templateUrl: './trip-page.html',
  styleUrl: './trip-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripPage implements OnInit {
  private readonly api = inject(TripExecutionApiService);

  /** Route param. */
  readonly id = input.required<string>();

  protected readonly trip = signal<Trip | null>(null);
  protected readonly loading = signal(true);
  protected readonly labels = TRIP_STATUS_LABELS;
  protected readonly tones = TRIP_STATUS_TONES;

  protected readonly boardedCount = computed(
    () => this.trip()?.boardings.filter(b => b.boarded).length ?? 0,
  );

  protected stopLabels(stops: RouteStop[]): string[] {
    return stops.map(stop => stop.label);
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.get(this.id()).subscribe({
      next: trip => {
        this.trip.set(trip);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
