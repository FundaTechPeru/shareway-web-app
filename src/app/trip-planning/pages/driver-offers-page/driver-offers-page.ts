import {CurrencyPipe, DatePipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatIconModule} from '@angular/material/icon';
import {MatInputModule} from '@angular/material/input';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {MatSelectModule} from '@angular/material/select';
import {RouterLink} from '@angular/router';
import {Observable, catchError, of} from 'rxjs';
import {NotificationService} from '../../../core/notifications/notification.service';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {NoticeBanner} from '../../../shared/components/notice-banner/notice-banner';
import {StatusChip} from '../../../shared/components/status-chip/status-chip';
import {
  DRIVER_AVAILABILITY_STATUS_LABELS,
  DRIVER_AVAILABILITY_STATUS_TONES,
  DriverAvailability,
  DriverGroupProposal,
} from '../../model/driver-availability.model';
import {OPERATION_ZONES, zoneLabel} from '../../model/places';
import {DriverAvailabilitiesApiService} from '../../services/driver-availabilities-api.service';
import {todayIso} from '../new-trip-request-page/new-trip-request-page';

/** Seats a driver can offer (vehicles have 1 to 8 seats). */
export const MAX_OFFERED_SEATS = 8;

/** The date is not in the past and the window ends after it starts. */
export function departureValidator(
  control: AbstractControl,
  now = new Date(),
): ValidationErrors | null {
  const v = control.value as {availableDate: string; startTime: string; endTime: string};
  const errors: ValidationErrors = {};
  if (v.availableDate && v.availableDate < todayIso(now)) {
    errors['pastDate'] = true;
  }
  if (v.startTime && v.endTime && v.endTime <= v.startTime) {
    errors['window'] = true;
  }
  return Object.keys(errors).length ? errors : null;
}

/**
 * Open departures first, soonest first; then accepted and rejected ones,
 * latest first.
 */
export function sortDepartures(list: DriverAvailability[]): DriverAvailability[] {
  const key = (a: DriverAvailability) => `${a.availableDate}${a.startTime}`;
  return [...list].sort((a, b) => {
    if ((a.status === 'OPEN') !== (b.status === 'OPEN')) {
      return a.status === 'OPEN' ? -1 : 1;
    }
    return a.status === 'OPEN' ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a));
  });
}

/**
 * "Mis salidas": the driver publishes departures for a date and accepts or
 * rejects the group of passengers matched with each one (US-21).
 */
@Component({
  selector: 'app-driver-offers-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ButtonVariantDirective,
    Card,
    EmptyState,
    NoticeBanner,
    StatusChip,
  ],
  templateUrl: './driver-offers-page.html',
  styleUrl: './driver-offers-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DriverOffersPage implements OnInit {
  private readonly api = inject(DriverAvailabilitiesApiService);
  private readonly notifications = inject(NotificationService);

  protected readonly zones = OPERATION_ZONES;
  protected readonly zoneLabel = zoneLabel;
  protected readonly seatOptions = Array.from({length: MAX_OFFERED_SEATS}, (_, i) => i + 1);
  protected readonly minDate = todayIso();
  protected readonly labels = DRIVER_AVAILABILITY_STATUS_LABELS;
  protected readonly tones = DRIVER_AVAILABILITY_STATUS_TONES;

  protected readonly departures = signal<DriverAvailability[]>([]);
  /** Passengers grouped in each open departure; null while loading or if it failed. */
  protected readonly groups = signal<Record<string, DriverGroupProposal[] | null>>({});
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  /** Id of the departure being accepted or rejected. */
  protected readonly busyId = signal<string | null>(null);
  protected readonly confirmingReject = signal<string | null>(null);

  readonly form = inject(NonNullableFormBuilder).group(
    {
      operationZone: ['', Validators.required],
      availableDate: [todayIso(), Validators.required],
      startTime: ['07:00', Validators.required],
      endTime: ['08:00', Validators.required],
      availableSeats: [
        3,
        [Validators.required, Validators.min(1), Validators.max(MAX_OFFERED_SEATS)],
      ],
    },
    {validators: control => departureValidator(control)},
  );

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.api.list().subscribe({
      next: list => {
        this.departures.set(sortDepartures(list));
        this.loading.set(false);
        for (const departure of list) {
          if (departure.status === 'OPEN') {
            this.loadGroup(departure.id);
          }
        }
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }

  private loadGroup(id: string): void {
    this.api
      .listProposals(id)
      .pipe(catchError(() => of(null)))
      .subscribe(group => this.groups.update(g => ({...g, [id]: group})));
  }

  protected group(id: string): DriverGroupProposal[] | null {
    return this.groups()[id] ?? null;
  }

  protected seatsTaken(id: string): number {
    return (this.group(id) ?? []).reduce((sum, p) => sum + (p.seatsRequested ?? 0), 0);
  }

  publish(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api.create({...v, availableSeats: Number(v.availableSeats)}).subscribe({
      next: created => {
        this.saving.set(false);
        this.departures.update(list => sortDepartures([created, ...list]));
        this.groups.update(g => ({...g, [created.id]: []}));
        this.form.reset();
        this.notifications.success('Salida publicada. Te avisaremos cuando haya pasajeros.');
      },
      error: () => this.saving.set(false),
    });
  }

  accept(departure: DriverAvailability): void {
    this.decide(departure, this.api.accept(departure.id), 'Grupo aceptado. Revisa Mis viajes.');
  }

  reject(departure: DriverAvailability): void {
    this.confirmingReject.set(null);
    this.decide(departure, this.api.reject(departure.id), 'Grupo rechazado.');
  }

  private decide(
    departure: DriverAvailability,
    action: Observable<DriverAvailability>,
    message: string,
  ): void {
    if (this.busyId()) {
      return;
    }
    this.busyId.set(departure.id);
    action.subscribe({
      next: updated => {
        this.busyId.set(null);
        this.departures.update(list =>
          sortDepartures(list.map(d => (d.id === updated.id ? updated : d))),
        );
        this.notifications.success(message);
      },
      error: () => this.busyId.set(null),
    });
  }
}
