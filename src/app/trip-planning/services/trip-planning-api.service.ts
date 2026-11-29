import {HttpClient} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable, map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {MatchProposal, NewTripRequest, TripRequest} from '../model/trip-request.model';

/** Times come as "HH:mm:ss" (LocalTime); the app uses "HH:mm". */
export function hhmm(time: string | null | undefined): string {
  return time?.slice(0, 5) ?? '';
}

function toTripRequest(dto: TripRequest): TripRequest {
  return {
    ...dto,
    earliestDeparture: hhmm(dto.earliestDeparture),
    latestDeparture: hhmm(dto.latestDeparture),
  };
}

function toMatchProposal(dto: MatchProposal): MatchProposal {
  return {...dto, startTime: hhmm(dto.startTime), endTime: hhmm(dto.endTime)};
}

/**
 * `/trip-requests` and their match proposals (PASSENGER). The passenger is
 * taken from the token by the backend, and GET only returns their requests.
 */
@Injectable({providedIn: 'root'})
export class TripPlanningApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/trip-requests`;

  create(request: NewTripRequest): Observable<TripRequest> {
    return this.http.post<TripRequest>(this.url, request).pipe(map(toTripRequest));
  }

  /** The logged-in passenger's requests. */
  list(): Observable<TripRequest[]> {
    return this.http.get<TripRequest[]>(this.url).pipe(map(list => list.map(toTripRequest)));
  }

  /** There is no GET /trip-requests/{id}; the request is taken from the list. */
  get(id: string): Observable<TripRequest | null> {
    return this.list().pipe(map(list => list.find(r => r.id === id) ?? null));
  }

  /** Asks the matching engine for proposals for this request. */
  requestProposals(requestId: string): Observable<MatchProposal[]> {
    return this.http
      .post<MatchProposal[]>(this.proposalsUrl(requestId), {})
      .pipe(map(list => list.map(toMatchProposal)));
  }

  listProposals(requestId: string): Observable<MatchProposal[]> {
    return this.http
      .get<MatchProposal[]>(this.proposalsUrl(requestId))
      .pipe(map(list => list.map(toMatchProposal)));
  }

  private proposalsUrl(requestId: string): string {
    return `${this.url}/${encodeURIComponent(requestId)}/match-proposals`;
  }
}
