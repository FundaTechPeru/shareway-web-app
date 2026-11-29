import {TestBed} from '@angular/core/testing';
import {RouteStops} from './route-stops';

describe('RouteStops', () => {
  it('lists origin, stops and destination in order', async () => {
    const fixture = TestBed.createComponent(RouteStops);
    fixture.componentRef.setInput('origin', 'Lince');
    fixture.componentRef.setInput('destination', '');
    fixture.componentRef.setInput('stops', ['Av. Arequipa 2450']);
    await fixture.whenStable();
    const items = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li')).map(
      li => li.textContent?.trim(),
    );
    expect(items).toEqual(['Lince', 'Av. Arequipa 2450', 'Destino']);
  });
});
