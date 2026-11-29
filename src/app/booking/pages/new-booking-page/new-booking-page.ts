import {CurrencyPipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressBarModule} from '@angular/material/progress-bar';
import {MatRadioModule} from '@angular/material/radio';
import {Router, RouterLink} from '@angular/router';
import {NotificationService} from '../../../core/notifications/notification.service';
import {CARD_BRAND_LABELS, PaymentMethodResponse} from '../../../payments/model/payment.model';
import {PaymentMethodsApiService} from '../../../payments/services/payment-methods-api.service';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {Card} from '../../../shared/components/card/card';
import {EmptyState} from '../../../shared/components/empty-state/empty-state';
import {NoticeBanner} from '../../../shared/components/notice-banner/notice-banner';
import {CreateBookingRequest, FareEstimate} from '../../model/booking.model';
import {BookingApiService} from '../../services/booking-api.service';

/** Value of the "use my latest active card" option. */
export const AUTO_CARD = '';

/**
 * Fare estimate (US-03) and reservation (US-04) of a match proposal. The
 * proposal arrives as query params: `requestId` (trip request) and `groupId`
 * (the driver's published availability).
 */
@Component({
  selector: 'app-new-booking-page',
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatRadioModule,
    NoticeBanner,
    Card,
    EmptyState,
    ButtonVariantDirective,
  ],
  templateUrl: './new-booking-page.html',
  styleUrl: './new-booking-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewBookingPage implements OnInit {
  private readonly api = inject(BookingApiService);
  private readonly cardsApi = inject(PaymentMethodsApiService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  /** Query params. */
  readonly requestId = input<string>();
  readonly groupId = input<string>();

  protected readonly fare = signal<FareEstimate | null>(null);
  protected readonly loadingFare = signal(false);
  protected readonly fareFailed = signal(false);
  /** null while loading or when the cards could not be loaded. */
  protected readonly cards = signal<PaymentMethodResponse[] | null>(null);
  protected readonly booking = signal(false);
  protected readonly brandLabels = CARD_BRAND_LABELS;
  protected readonly autoCard = AUTO_CARD;
  protected readonly ready = computed(() => !!this.requestId() && !!this.groupId());
  /** The passenger has no card: the booking could not be paid. */
  protected readonly noCards = computed(() => this.cards()?.length === 0);

  readonly card = new FormControl<string>(AUTO_CARD, {nonNullable: true});

  /**
   * One key per reservation attempt: it is created on the first click and
   * reused if the user retries after an error, so the backend can detect
   * duplicates. It is cleared once the booking is accepted.
   */
  private idempotencyKey: string | null = null;

  ngOnInit(): void {
    if (!this.ready()) {
      return;
    }
    this.loadFare();
    this.cardsApi.list().subscribe({
      next: cards => this.cards.set(cards),
      error: () => this.cards.set(null),
    });
  }

  protected loadFare(): void {
    this.loadingFare.set(true);
    this.fareFailed.set(false);
    this.api.estimateFare(this.groupId()!).subscribe({
      next: fare => {
        this.fare.set(fare);
        this.loadingFare.set(false);
      },
      error: () => {
        this.loadingFare.set(false);
        this.fareFailed.set(true);
      },
    });
  }

  reserve(): void {
    const requestId = this.requestId();
    const groupId = this.groupId();
    if (!requestId || !groupId || this.booking() || this.noCards()) {
      return;
    }
    const body: CreateBookingRequest = {requestId, groupId};
    if (this.card.value !== AUTO_CARD) {
      body.paymentMethodId = this.card.value;
    }
    this.idempotencyKey ??= crypto.randomUUID();
    this.booking.set(true);
    this.api.create(body, this.idempotencyKey).subscribe({
      next: created => {
        this.idempotencyKey = null;
        this.booking.set(false);
        this.notifications.success('Reserva enviada. Te confirmaremos en breve.');
        void this.router.navigate(['/passenger/bookings', created.bookingId]);
      },
      error: () => this.booking.set(false),
    });
  }
}
