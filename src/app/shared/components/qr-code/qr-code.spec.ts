import {TestBed} from '@angular/core/testing';
import {QrCode, qrPath} from './qr-code';

describe('QrCode', () => {
  it('builds a square path with a quiet zone', () => {
    const {path, size} = qrPath('qr-token-123');
    // Version 1 has 21 modules per side, plus 2 modules of margin on each side.
    expect(size).toBeGreaterThanOrEqual(25);
    expect(path.startsWith('M2 2h1v1h-1z')).toBe(true);
    expect(qrPath('qr-token-123').path).toBe(path);
    expect(qrPath('other').path).not.toBe(path);
  });

  it('renders an accessible SVG', async () => {
    const fixture = TestBed.createComponent(QrCode);
    fixture.componentRef.setInput('value', 'qr-token-123');
    fixture.componentRef.setInput('label', 'Código QR de abordaje');
    fixture.componentRef.setInput('size', 160);
    await fixture.whenStable();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    expect(svg.getAttribute('aria-label')).toBe('Código QR de abordaje');
    expect(svg.getAttribute('width')).toBe('160');
    expect(svg.querySelector('path')?.getAttribute('d')).toContain('h1v1h-1z');
  });
});
