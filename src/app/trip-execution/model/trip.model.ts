import {StatusTone} from '../../shared/components/status-chip/status-chip';

/** App-level trip status (the service answers in Spanish; see the adapter). */
export type TripStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'UNKNOWN';

/** A passenger of the trip and whether they boarded (read only in the web). */
export interface Boarding {
  bookingId: string;
  passengerId: string;
  boarded: boolean;
  boardedAt: string | null;
  failedAttempts: number;
  locked: boolean;
}

/** A point of the route: pickup, drop-off or waypoint. */
export interface RouteStop {
  label: string;
  lat: number | null;
  lng: number | null;
}

export interface TripRoute {
  /** ISO date-time of the scheduled departure. */
  scheduledDeparture: string | null;
  origin: string;
  destination: string;
  stops: RouteStop[];
}

export interface Trip {
  id: string;
  groupId: string;
  driverId: string;
  vehicleId: string | null;
  status: TripStatus;
  /** Raw status from the service, shown when it is not a known value. */
  rawStatus: string;
  startedAt: string | null;
  finishedAt: string | null;
  boardings: Boarding[];
  route: TripRoute | null;
}

export const TRIP_STATUS_LABELS: Record<TripStatus, string> = {
  SCHEDULED: 'Programado',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Finalizado',
  CANCELLED: 'Cancelado',
  UNKNOWN: 'Desconocido',
};

export const TRIP_STATUS_TONES: Record<TripStatus, StatusTone> = {
  SCHEDULED: 'success',
  IN_PROGRESS: 'warning',
  COMPLETED: 'neutral',
  CANCELLED: 'error',
  UNKNOWN: 'neutral',
};

/** Trips still ahead of the driver ("Próximos"); the rest go to "Historial". */
export function isUpcoming(trip: Trip): boolean {
  return trip.status === 'SCHEDULED' || trip.status === 'IN_PROGRESS';
}
