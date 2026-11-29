import {StatusTone} from '../../shared/components/status-chip/status-chip';
import {MatchProposalStatus} from './trip-request.model';

export type DriverAvailabilityStatus = 'OPEN' | 'ACCEPTED' | 'REJECTED';

/**
 * POST /driver-availabilities (CreateDriverAvailabilityRequest): a departure
 * the driver publishes for one date. Its id becomes the `groupId` of the
 * passengers matched with it. The driver is taken from the token.
 */
export interface NewDriverAvailability {
  operationZone: string;
  /** YYYY-MM-DD */
  availableDate: string;
  /** HH:mm */
  startTime: string;
  /** HH:mm */
  endTime: string;
  availableSeats: number;
}

/** DriverAvailabilityResponse */
export interface DriverAvailability extends NewDriverAvailability {
  id: string;
  driverId: string;
  status: DriverAvailabilityStatus;
}

/** DriverGroupProposalResponse: a passenger request matched with a departure. */
export interface DriverGroupProposal {
  id: string;
  groupId: string;
  requestId: string;
  originLabel: string;
  destinationLabel: string;
  seatsRequested: number;
  estimatedFare: number;
  estimatedDurationMinutes: number;
  status: MatchProposalStatus;
}

export const DRIVER_AVAILABILITY_STATUS_LABELS: Record<DriverAvailabilityStatus, string> = {
  OPEN: 'Abierta',
  ACCEPTED: 'Aceptada',
  REJECTED: 'Rechazada',
};

export const DRIVER_AVAILABILITY_STATUS_TONES: Record<DriverAvailabilityStatus, StatusTone> = {
  OPEN: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'error',
};
