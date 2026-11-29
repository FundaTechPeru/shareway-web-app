import {Routes} from '@angular/router';

/** Mounted under /driver/trips. */
export const TRIP_EXECUTION_ROUTES: Routes = [
  {
    path: '',
    title: 'Mis viajes · ShareWay',
    loadComponent: () => import('./pages/trips-page/trips-page').then(m => m.TripsPage),
  },
  {
    path: ':id',
    title: 'Viaje · ShareWay',
    loadComponent: () => import('./pages/trip-page/trip-page').then(m => m.TripPage),
  },
];

/**
 * Public emergency tracking link, mounted at /seguimiento (no login). The
 * path is in Spanish because the backend builds this URL (plan, section 4.4).
 */
export const TRACKING_ROUTES: Routes = [
  {
    path: ':token',
    title: 'Seguimiento del viaje · ShareWay',
    loadComponent: () => import('./pages/tracking-page/tracking-page').then(m => m.TrackingPage),
  },
];
