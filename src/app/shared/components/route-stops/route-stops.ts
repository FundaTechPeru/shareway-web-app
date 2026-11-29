import {ChangeDetectionStrategy, Component, input} from '@angular/core';

/**
 * Vertical route: origin, intermediate stops and destination joined by a
 * line (primary ring for the origin, amber dot for the destination).
 */
@Component({
  selector: 'app-route-stops',
  template: `
    <ol class="stops" aria-label="Ruta del viaje">
      <li class="stop stop--origin">
        <span class="marker" aria-hidden="true"></span>
        <span>{{ origin() || 'Origen' }}</span>
      </li>
      @for (stop of stops(); track $index) {
        <li class="stop">
          <span class="marker" aria-hidden="true"></span>
          <span>{{ stop }}</span>
        </li>
      }
      <li class="stop stop--destination">
        <span class="marker" aria-hidden="true"></span>
        <span>{{ destination() || 'Destino' }}</span>
      </li>
    </ol>
  `,
  styles: `
    .stops {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .stop {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 40px;

      &:not(:last-child)::after {
        position: absolute;
        top: 27px;
        left: 6px;
        width: 2px;
        height: 26px;
        background: var(--sw-color-border);
        content: '';
      }
    }

    .marker {
      flex-shrink: 0;
      width: 14px;
      height: 14px;
      border: 3px solid var(--sw-color-border-strong);
      border-radius: 50%;
      background: var(--sw-color-surface);
    }

    .stop--origin .marker {
      border-color: var(--sw-color-primary);
    }

    .stop--destination .marker {
      border-color: var(--sw-color-accent);
      background: var(--sw-color-accent);
    }

    .stop--origin,
    .stop--destination {
      font-weight: 500;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteStops {
  readonly origin = input.required<string>();
  readonly destination = input.required<string>();
  readonly stops = input<readonly string[]>([]);
}
