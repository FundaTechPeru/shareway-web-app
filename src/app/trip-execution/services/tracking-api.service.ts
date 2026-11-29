import {HttpClient, HttpContext, HttpErrorResponse} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable, defer, map, of, throwError} from 'rxjs';
import {environment} from '../../../environments/environment';
import {PUBLIC_REQUEST} from '../../core/http/auth.interceptor';
import {SILENT_STATUSES} from '../../core/http/error.interceptor';
import {PublicTracking, TrackingStatus} from '../model/tracking.model';
import {RutaDto, toTripRoute} from './trip-execution-api.service';

// --- Wire format (Spanish). Never leaves this file. ---

export interface SeguimientoDto {
  estado: string;
  alerta?: {tipo: string; creadaEn: string; atendida: boolean} | null;
  conductor?: {nombre?: string; placa?: string; vehiculo?: string} | null;
  ruta?: RutaDto | null;
  ultimaActualizacion?: string | null;
  expiraEn?: string | null;
}

const STATUS_BY_ESTADO: Record<string, TrackingStatus> = {
  EN_CURSO: 'IN_PROGRESS',
  ALERTA: 'ALERT',
  FINALIZADO: 'FINISHED',
};

export function toPublicTracking(dto: SeguimientoDto): PublicTracking {
  const route = toTripRoute(dto.ruta);
  return {
    status: STATUS_BY_ESTADO[(dto.estado ?? '').toUpperCase()] ?? 'UNKNOWN',
    alert: dto.alerta
      ? {type: dto.alerta.tipo, createdAt: dto.alerta.creadaEn, attended: !!dto.alerta.atendida}
      : null,
    driver: {
      name: dto.conductor?.nombre ?? '',
      plate: dto.conductor?.placa ?? '',
      vehicle: dto.conductor?.vehiculo ?? '',
    },
    route: route ?? {origin: '', destination: '', scheduledDeparture: null, stops: []},
    lastUpdatedAt: dto.ultimaActualizacion ?? null,
    expiresAt: dto.expiraEn ?? null,
  };
}

/**
 * Simulated answers for local demos while the backend does not publish the
 * tracking endpoint. Only used outside production, for tokens that start
 * with `demo-`. TODO(backend): remove once GET /public/tracking/{token}
 * exists in Trip Execution and the gateway (plan, section 4.4).
 */
export function simulatedTracking(token: string, now = Date.now()): SeguimientoDto | null {
  const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  const base: SeguimientoDto = {
    estado: 'EN_CURSO',
    conductor: {nombre: 'Conductor de prueba', placa: 'ABC-123', vehiculo: 'Auto gris'},
    ruta: {
      salidaProgramada: minutesAgo(20),
      origen: 'Pueblo Libre (Plaza Bolívar)',
      destino: 'San Isidro (Centro Financiero)',
      puntos: ['Av. Brasil cdra. 20', 'Av. Javier Prado Oeste'],
    },
    ultimaActualizacion: minutesAgo(2),
    expiraEn: new Date(now + 3 * 3_600_000).toISOString(),
  };
  switch (token) {
    case 'demo-en-curso':
      return base;
    case 'demo-alerta':
      return {
        ...base,
        estado: 'ALERTA',
        alerta: {tipo: 'PANICO', creadaEn: minutesAgo(5), atendida: false},
      };
    case 'demo-finalizado':
      return {...base, estado: 'FINALIZADO'};
    default:
      return null;
  }
}

/** Public emergency tracking link (no login), from Trip Execution. */
@Injectable({providedIn: 'root'})
export class TrackingApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/public/tracking`;

  /** 410 means expired or revoked and 404 unknown: the page shows them, not a snackbar. */
  get(token: string): Observable<PublicTracking> {
    if (!environment.production && token.startsWith('demo-')) {
      return defer(() => {
        const dto = simulatedTracking(token);
        return dto
          ? of(dto)
          : throwError(() => new HttpErrorResponse({status: token === 'demo-vencido' ? 410 : 404}));
      }).pipe(map(toPublicTracking));
    }
    return this.http
      .get<SeguimientoDto>(`${this.url}/${encodeURIComponent(token)}`, {
        context: new HttpContext().set(PUBLIC_REQUEST, true).set(SILENT_STATUSES, [401, 404, 410]),
      })
      .pipe(map(toPublicTracking));
  }
}
