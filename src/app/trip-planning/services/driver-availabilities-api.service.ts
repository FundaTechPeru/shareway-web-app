import {HttpClient} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable, map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {
  DriverAvailability,
  DriverGroupProposal,
  NewDriverAvailability,
} from '../model/driver-availability.model';
import {hhmm} from './trip-planning-api.service';

function toDriverAvailability(dto: DriverAvailability): DriverAvailability {
  return {...dto, startTime: hhmm(dto.startTime), endTime: hhmm(dto.endTime)};
}

/**
 * `/driver-availabilities` (DRIVER): the departures a driver publishes
 * ("Mis salidas") and the group of passengers matched with each one (US-21).
 * Not to be confused with the weekly schedule of Driver Management.
 */
@Injectable({providedIn: 'root'})
export class DriverAvailabilitiesApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/driver-availabilities`;

  create(availability: NewDriverAvailability): Observable<DriverAvailability> {
    return this.http
      .post<DriverAvailability>(this.url, availability)
      .pipe(map(toDriverAvailability));
  }

  /** The departures published by the logged-in driver. */
  list(): Observable<DriverAvailability[]> {
    return this.http
      .get<DriverAvailability[]>(this.url)
      .pipe(map(list => list.map(toDriverAvailability)));
  }

  /** Passenger requests grouped in this departure. */
  listProposals(id: string): Observable<DriverGroupProposal[]> {
    return this.http.get<DriverGroupProposal[]>(`${this.itemUrl(id)}/match-proposals`);
  }

  accept(id: string): Observable<DriverAvailability> {
    return this.http
      .post<DriverAvailability>(`${this.itemUrl(id)}/accept`, {})
      .pipe(map(toDriverAvailability));
  }

  reject(id: string): Observable<DriverAvailability> {
    return this.http
      .post<DriverAvailability>(`${this.itemUrl(id)}/reject`, {})
      .pipe(map(toDriverAvailability));
  }

  private itemUrl(id: string): string {
    return `${this.url}/${encodeURIComponent(id)}`;
  }
}
