import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {environment} from '../../../environments/environment';
import {DriverAvailability, NewDriverAvailability} from '../model/driver-availability.model';
import {DriverAvailabilitiesApiService} from './driver-availabilities-api.service';

describe('DriverAvailabilitiesApiService', () => {
  const url = `${environment.apiBaseUrl}/driver-availabilities`;
  let http: HttpTestingController;
  let service: DriverAvailabilitiesApiService;

  const newAvailability: NewDriverAvailability = {
    operationZone: 'PUEBLO_LIBRE',
    availableDate: '2026-12-01',
    startTime: '07:00',
    endTime: '08:00',
    availableSeats: 3,
  };
  const dto = {
    ...newAvailability,
    id: 'av-1',
    driverId: 'd-1',
    startTime: '07:00:00',
    endTime: '08:00:00',
    status: 'OPEN',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(DriverAvailabilitiesApiService);
  });

  afterEach(() => http.verify());

  it('publishes a departure without a driver id', () => {
    let created: DriverAvailability | undefined;
    service.create(newAvailability).subscribe(a => (created = a));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(newAvailability);
    req.flush(dto);
    expect(created?.startTime).toBe('07:00');
  });

  it('lists the driver departures', () => {
    let list: DriverAvailability[] = [];
    service.list().subscribe(l => (list = l));
    http.expectOne(r => r.method === 'GET' && r.url === url).flush([dto]);
    expect(list[0].endTime).toBe('08:00');
  });

  it('lists the passengers grouped in a departure', () => {
    service.listProposals('av-1').subscribe();
    http.expectOne(`${url}/av-1/match-proposals`).flush([]);
  });

  it('accepts and rejects a group', () => {
    let status = '';
    service.accept('av-1').subscribe(a => (status = a.status));
    const accept = http.expectOne(`${url}/av-1/accept`);
    expect(accept.request.method).toBe('POST');
    accept.flush({...dto, status: 'ACCEPTED'});
    expect(status).toBe('ACCEPTED');

    service.reject('av-1').subscribe(a => (status = a.status));
    const reject = http.expectOne(`${url}/av-1/reject`);
    expect(reject.request.method).toBe('POST');
    reject.flush({...dto, status: 'REJECTED'});
    expect(status).toBe('REJECTED');
  });
});
