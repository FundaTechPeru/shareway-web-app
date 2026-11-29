import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {APP_DOWNLOAD_URL, LandingPage} from './landing-page';

describe('LandingPage', () => {
  async function render(): Promise<HTMLElement> {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
    const fixture = TestBed.createComponent(LandingPage);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the hero, the three steps, both audiences and safety', async () => {
    const el = await render();
    expect(el.querySelector('h1')?.textContent).toContain(
      'Viajes compartidos programados con conductores verificados',
    );
    expect(el.querySelectorAll('.step').length).toBe(3);
    expect(el.textContent).toContain('Para pasajeros');
    expect(el.textContent).toContain('Para conductores');
    expect(el.textContent).toContain('Verificación en dos pasos');
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('links to login, register and the app download', async () => {
    const el = await render();
    const hrefs = Array.from(el.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(hrefs).toContain('/login');
    expect(hrefs).toContain('/register');
    expect(hrefs).toContain(APP_DOWNLOAD_URL);
  });
});
