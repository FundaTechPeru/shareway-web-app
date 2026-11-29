import {ChangeDetectionStrategy, Component} from '@angular/core';
import {RouterLink} from '@angular/router';
import {BrandLogo} from '../brand-logo/brand-logo';

/**
 * White top bar of the public pages (landing, tracking): logo and name on the
 * left, projected actions on the right (EME-03).
 */
@Component({
  selector: 'app-public-header',
  imports: [RouterLink, BrandLogo],
  template: `
    <div class="inner">
      <a class="brand" routerLink="/" aria-label="ShareWay, inicio">
        <app-brand-logo [size]="40" />
        <span class="name">ShareWay</span>
      </a>
      <div class="actions"><ng-content /></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      border-bottom: 1px solid var(--sw-color-border);
      background: var(--sw-color-surface);
    }

    .inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      max-width: var(--sw-content-max-width);
      min-height: 64px;
      margin: 0 auto;
      padding: 8px var(--sw-page-padding);
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      color: var(--sw-color-primary-dark);
      font:
        700 22px/28px Roboto,
        sans-serif;
      text-decoration: none;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicHeader {}
