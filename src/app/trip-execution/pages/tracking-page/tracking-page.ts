import {DatePipe} from '@angular/common';
import {HttpErrorResponse} from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {Subscription, catchError, interval, map, of, startWith, switchMap, takeWhile} from 'rxjs';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {NoticeBanner} from '../../../shared/components/notice-banner/notice-banner';
import {PublicHeader} from '../../../shared/components/public-header/public-header';
import {RouteStops} from '../../../shared/components/route-stops/route-stops';
import {StatusChip} from '../../../shared/components/status-chip/status-chip';
import {
  PublicTracking,
  TrackingView,
  alertTypeLabel,
  toTrackingView,
  updatedAgo,
} from '../../model/tracking.model';
import {TrackingApiService} from '../../services/tracking-api.service';

/** How often the page refreshes while the trip is in progress. */
export const TRACKING_REFRESH_MS = new InjectionToken<number>('TRACKING_REFRESH_MS', {
  factory: () => 30_000,
});

/** Police emergency number in Peru. */
export const POLICE_PHONE = '105';

/** Page view for a failed request: 410 expired, 404 unknown, anything else an error. */
export function errorView(error: unknown): TrackingView {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  if (status === 410) {
    return {kind: 'expired', tracking: null};
  }
  return status === 404 ? {kind: 'notFound'} : {kind: 'error'};
}

function isActive(view: TrackingView | null): boolean {
  return view?.kind === 'live' || view?.kind === 'alertSent';
}

/**
 * Public page of the emergency tracking link (`/seguimiento/:token`, no
 * login). It is what the emergency contact sees when opening the link that
 * the mobile app shares. It refreshes every 30 s while the trip is active.
 */
@Component({
  selector: 'app-tracking-page',
  imports: [
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    ButtonVariantDirective,
    Card,
    EmptyState,
    NoticeBanner,
    PublicHeader,
    RouteStops,
    StatusChip,
  ],
  templateUrl: './tracking-page.html',
  styleUrl: './tracking-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackingPage implements OnInit {
  private readonly api = inject(TrackingApiService);
  private readonly refreshMs = inject(TRACKING_REFRESH_MS);
  private readonly destroyRef = inject(DestroyRef);
  private polling: Subscription | null = null;

  /** Route param. */
  readonly token = input.required<string>();

  protected readonly view = signal<TrackingView | null>(null);
  /** The last refresh failed while showing data: the data may be old. */
  protected readonly stale = signal(false);
  protected readonly now = signal(Date.now());
  protected readonly policePhone = POLICE_PHONE;
  protected readonly alertTypeLabel = alertTypeLabel;

  protected readonly tracking = computed<PublicTracking | null>(() => {
    const view = this.view();
    return view && 'tracking' in view ? view.tracking : null;
  });
  protected readonly updated = computed(() =>
    updatedAgo(this.tracking()?.lastUpdatedAt ?? null, this.now()),
  );
  protected readonly stops = computed(
    () => this.tracking()?.route.stops.map(stop => stop.label) ?? [],
  );

  ngOnInit(): void {
    this.start();
  }

  /** Loads now and every `refreshMs` while the trip is active. */
  protected start(): void {
    this.polling?.unsubscribe();
    this.polling = interval(this.refreshMs)
      .pipe(
        startWith(0),
        switchMap(() =>
          this.api.get(this.token()).pipe(
            map(toTrackingView),
            catchError((error: unknown) => of(errorView(error))),
          ),
        ),
        map(next => {
          // A failed refresh keeps the data already on screen.
          if (next.kind === 'error' && isActive(this.view())) {
            this.stale.set(true);
            return this.view()!;
          }
          this.stale.set(false);
          return next;
        }),
        takeWhile(view => isActive(view), true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(view => {
        this.view.set(view);
        this.now.set(Date.now());
      });
  }
}
