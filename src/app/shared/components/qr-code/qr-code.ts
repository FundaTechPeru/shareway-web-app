import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import qrcode from 'qrcode-generator';

/** Quiet zone around the code, in modules. */
const MARGIN = 2;

/** SVG path (one 1x1 square per dark module) and size of a QR code. */
export function qrPath(value: string): {path: string; size: number} {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        path += `M${col + MARGIN} ${row + MARGIN}h1v1h-1z`;
      }
    }
  }
  return {path, size: count + MARGIN * 2};
}

/** QR code drawn as an inline SVG, so it stays sharp on any screen. */
@Component({
  selector: 'app-qr-code',
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + code().size + ' ' + code().size"
      [attr.width]="size()"
      [attr.height]="size()"
      role="img"
      [attr.aria-label]="label()"
      shape-rendering="crispEdges"
    >
      <rect [attr.width]="code().size" [attr.height]="code().size" fill="#FFFFFF" />
      <path [attr.d]="code().path" fill="#132329" />
    </svg>
  `,
  styles: ':host { display: inline-flex; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrCode {
  readonly value = input.required<string>();
  readonly size = input(200);
  readonly label = input('Código QR');

  protected readonly code = computed(() => qrPath(this.value()));
}
