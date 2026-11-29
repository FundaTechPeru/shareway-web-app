import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {environment} from '../../../environments/environment';
import {MatchProposal, NewTripRequest, TripRequest} from '../model/trip-request.model';
import {TripPlanningApiService, hhmm} from './trip-planning-api.service';

describe('TripPlanningApiService', () => {
  const url = `${environment.apiBaseUrl}/trip-requests`;
  let http: HttpTestingController;
  let service: TripPlanningApiService;

  const newRequest: NewTripRequest = {
    originLabel: 'Pueblo Libre',
    destinationLabel: 'UPC Monterrico',
    operationZone: 'PUEBLO_LIBRE',
    originLat: -12.07,
    originLng: -77.06,
    destinationLat: -12.1,
    destinationLng: -76.96,
    travelDate: '2026-11-20',
    earliestDeparture: '07:00',
    latestDeparture: '07:30',
    seatsRequested: 1,
  };

  const dto = {
    id: 'a1b2c3d4-0000-4000-8000-000000000010',
    passengerId: 'a1b2c3d4-0000-4000-8000-000000000007',
    originLabel: 'Pueblo Libre',
    destinationLabel: 'UPC Monterrico',
    operationZone: 'PUEBLO_LIBRE',
    travelDate: '2026-11-20',
    earliestDeparture: '07:00:00',
    latestDeparture: '07:30:00',
    seatsRequested: 1,
    status: 'PENDING_MATCH',
    createdAt: '2026-11-18T10:00:00Z',
  };

  const proposal = {
    id: 'p-1',
    groupId: 'g-1',
    driverId: 'd-1',
    availableDate: '2026-11-20',
    startTime: '07:00:00',
    endTime: '08:00:00',
    estimatedFare: 8.5,
    estimatedDurationMinutes: 25,
    status: 'PROPOSED',
    createdAt: '2026-11-18T10:05:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(TripPlanningApiService);
  });

  afterEach(() => http.verify());

  it('trims times to HH:mm', () => {
    expect(hhmm('07:00:00')).toBe('07:00');
    expect(hhmm('07:00')).toBe('07:00');
    expect(hhmm(null)).toBe('');
  });

  it('creates a request without a passenger id', () => {
    let created: TripRequest | undefined;
    service.create(newRequest).subscribe(r => (created = r));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(newRequest);
    expect('passengerId' in req.request.body).toBe(false);
    req.flush(dto);
    expect(created?.id).toBe(dto.id);
    expect(created?.earliestDeparture).toBe('07:00');
  });

  it('lists the passenger requests and finds one by id', () => {
    let list: TripRequest[] = [];
    service.list().subscribe(l => (list = l));
    http.expectOne(url).flush([dto]);
    expect(list[0].passengerId).toBe(dto.passengerId);
    expect(list[0].latestDeparture).toBe('07:30');

    let found: TripRequest | null | undefined;
    service.get('missing').subscribe(r => (found = r));
    http.expectOne(url).flush([dto]);
    expect(found).toBeNull();
  });

  it('requests and lists match proposals with their group and schedule', () => {
    let created: MatchProposal[] = [];
    service.requestProposals(dto.id).subscribe(list => (created = list));
    const post = http.expectOne(`${url}/${dto.id}/match-proposals`);
    expect(post.request.method).toBe('POST');
    post.flush([proposal]);
    expect(created[0].groupId).toBe('g-1');
    expect(created[0].startTime).toBe('07:00');
    expect(created[0].endTime).toBe('08:00');

    let listed: MatchProposal[] = [];
    service.listProposals(dto.id).subscribe(list => (listed = list));
    http
      .expectOne(r => r.method === 'GET' && r.url === `${url}/${dto.id}/match-proposals`)
      .flush([proposal]);
    expect(listed.length).toBe(1);
  });
});
