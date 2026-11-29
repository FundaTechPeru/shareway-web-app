import {RouteStop} from './trip.model';

/** State of a shared trip, as the public tracking endpoint reports it. */
export type TrackingStatus = 'IN_PROGRESS' | 'ALERT' | 'FINISHED' | 'UNKNOWN';

export interface TrackingAlert {
  /** Raw alert type from the service (for example `PANICO`). */
  type: string;
  createdAt: string;
  attended: boolean;
}

/** GET /public/tracking/{token}: minimal data, never ids, emails or phones. */
export interface PublicTracking {
  status: TrackingStatus;
  alert: TrackingAlert | null;
  driver: {name: string; plate: string; vehicle: string};
  route: {
    origin: string;
    destination: string;
    scheduledDeparture: string | null;
    stops: RouteStop[];
  };
  lastUpdatedAt: string | null;
  expiresAt: string | null;
}

/**
 * What the page shows. Same three states as the mobile app (`live`,
 * `alertSent`, `expired`), plus a link that does not exist and a load error.
 */
export type TrackingView =
  | {kind: 'live'; tracking: PublicTracking}
  | {kind: 'alertSent'; tracking: PublicTracking}
  | {kind: 'expired'; tracking: PublicTracking | null}
  | {kind: 'notFound'}
  | {kind: 'error'};

export function toTrackingView(tracking: PublicTracking): TrackingView {
  if (tracking.status === 'FINISHED') {
    return {kind: 'expired', tracking};
  }
  if (tracking.status === 'ALERT' || tracking.alert) {
    return {kind: 'alertSent', tracking};
  }
  return {kind: 'live', tracking};
}

/** "hace X min" for the last update. */
export function updatedAgo(iso: string | null, now: number): string {
  if (!iso) {
    return 'sin datos';
  }
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (Number.isNaN(minutes)) {
    return 'sin datos';
  }
  if (minutes < 1) {
    return 'hace menos de 1 min';
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  return `hace ${Math.floor(minutes / 60)} h`;
}

/** `PANICO_BOTON` → `Panico boton`. The alert types are not documented yet. */
export function alertTypeLabel(type: string): string {
  const known: Record<string, string> = {
    PANICO: 'Botón de pánico',
    SOS: 'Botón de pánico',
    PANIC: 'Botón de pánico',
    ACCIDENTE: 'Accidente',
    DESVIO: 'Desvío de la ruta',
    DESVIO_RUTA: 'Desvío de la ruta',
    PARADA_PROLONGADA: 'Parada prolongada',
    OTRO: 'Otro',
  };
  const key = (type ?? '').toUpperCase();
  if (known[key]) {
    return known[key];
  }
  const words = key.replace(/_/g, ' ').toLowerCase().trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Alerta';
}
