import {HttpClient} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable, map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {Boarding, RouteStop, Trip, TripRoute, TripStatus} from '../model/trip.model';

// --- Wire format (Spanish). Never leaves the trip-execution services. ---

interface AbordajeDto {
  reservaId: string;
  pasajeroId: string;
  abordo: boolean;
  abordadoEn: string | null;
  intentosFallidos: number;
  bloqueado: boolean;
}

/** A point may come as plain text or as an object; the shape is not documented. */
export type PuntoDto =
  | string
  | {
      nombre?: string;
      etiqueta?: string;
      descripcion?: string;
      direccion?: string;
      label?: string;
      lat?: number;
      lng?: number;
      latitud?: number;
      longitud?: number;
    };

export interface RutaDto {
  salidaProgramada?: string | null;
  origen?: PuntoDto | null;
  destino?: PuntoDto | null;
  puntos?: PuntoDto[] | null;
}

interface ViajeDto {
  id: string;
  grupoId: string;
  conductorId: string;
  vehiculoId?: string | null;
  estado: string;
  inicioReal: string | null;
  finReal: string | null;
  abordajes: AbordajeDto[] | null;
  ruta?: RutaDto | null;
}

const STATUS_BY_ESTADO: Record<string, TripStatus> = {
  PROGRAMADO: 'SCHEDULED',
  PENDIENTE: 'SCHEDULED',
  CREADO: 'SCHEDULED',
  SCHEDULED: 'SCHEDULED',
  EN_CURSO: 'IN_PROGRESS',
  INICIADO: 'IN_PROGRESS',
  IN_PROGRESS: 'IN_PROGRESS',
  FINALIZADO: 'COMPLETED',
  COMPLETADO: 'COMPLETED',
  COMPLETED: 'COMPLETED',
  CANCELADO: 'CANCELLED',
  CANCELLED: 'CANCELLED',
};

export function toTripStatus(estado: string): TripStatus {
  return STATUS_BY_ESTADO[(estado ?? '').toUpperCase()] ?? 'UNKNOWN';
}

export function toRouteStop(punto: PuntoDto | null | undefined): RouteStop {
  if (punto === null || punto === undefined) {
    return {label: '', lat: null, lng: null};
  }
  if (typeof punto === 'string') {
    return {label: punto, lat: null, lng: null};
  }
  return {
    label:
      punto.nombre ?? punto.etiqueta ?? punto.descripcion ?? punto.direccion ?? punto.label ?? '',
    lat: punto.lat ?? punto.latitud ?? null,
    lng: punto.lng ?? punto.longitud ?? null,
  };
}

export function toTripRoute(ruta: RutaDto | null | undefined): TripRoute | null {
  if (!ruta) {
    return null;
  }
  return {
    scheduledDeparture: ruta.salidaProgramada ?? null,
    origin: toRouteStop(ruta.origen).label,
    destination: toRouteStop(ruta.destino).label,
    stops: (ruta.puntos ?? []).map(toRouteStop).filter(stop => stop.label !== ''),
  };
}

function toBoarding(dto: AbordajeDto): Boarding {
  return {
    bookingId: dto.reservaId,
    passengerId: dto.pasajeroId,
    boarded: dto.abordo,
    boardedAt: dto.abordadoEn,
    failedAttempts: dto.intentosFallidos ?? 0,
    locked: dto.bloqueado,
  };
}

export function toTrip(dto: ViajeDto): Trip {
  return {
    id: dto.id,
    groupId: dto.grupoId,
    driverId: dto.conductorId,
    vehicleId: dto.vehiculoId ?? null,
    status: toTripStatus(dto.estado),
    rawStatus: dto.estado,
    startedAt: dto.inicioReal,
    finishedAt: dto.finReal,
    boardings: (dto.abordajes ?? []).map(toBoarding),
    route: toTripRoute(dto.ruta),
  };
}

/**
 * Adapter for the Trip Execution service, which speaks Spanish (the gateway
 * maps /api/v1/trips to /api/viajes). Read only: the trip is operated from
 * the mobile app, so the web only lists and shows the driver's trips.
 */
@Injectable({providedIn: 'root'})
export class TripExecutionApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/trips`;

  /** The logged-in driver's trips. */
  listMine(): Observable<Trip[]> {
    return this.http.get<ViajeDto[]>(`${this.url}/mine`).pipe(map(list => list.map(toTrip)));
  }

  get(tripId: string): Observable<Trip> {
    return this.http.get<ViajeDto>(`${this.url}/${encodeURIComponent(tripId)}`).pipe(map(toTrip));
  }
}
