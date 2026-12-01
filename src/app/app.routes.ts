import {Routes} from '@angular/router';
import {authGuard, guestGuard, roleGuard} from './core/guards/auth.guards';

/** `/` is the public landing page; guestGuard sends logged-in users to their home. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'ShareWay · Viajes compartidos programados',
    canActivate: [guestGuard],
    loadComponent: () => import('./core/layout/landing/landing-page').then(m => m.LandingPage),
  },
  {
    path: '',
    loadChildren: () => import('./iam/iam.routes').then(m => m.IAM_ROUTES),
  },
  {
    path: 'passenger',
    canActivate: [authGuard, roleGuard('PASSENGER')],
    loadComponent: () => import('./core/layout/shell/shell').then(m => m.Shell),
    children: [
      {path: '', pathMatch: 'full', redirectTo: 'home'},
      {
        path: 'home',
        title: 'Inicio · ShareWay',
        loadComponent: () =>
          import('./core/layout/passenger-home/passenger-home-page').then(m => m.PassengerHomePage),
      },
      {
        path: 'trip-requests',
        loadChildren: () =>
          import('./trip-planning/trip-planning.routes').then(m => m.TRIP_PLANNING_ROUTES),
      },
      {
        path: 'bookings',
        loadChildren: () => import('./booking/booking.routes').then(m => m.BOOKING_ROUTES),
      },
      {
        path: 'become-driver',
        loadChildren: () =>
          import('./driver-management/driver-management.routes').then(m => m.BECOME_DRIVER_ROUTES),
      },
      {
        path: 'account',
        loadChildren: () => import('./iam/iam.routes').then(m => m.ACCOUNT_ROUTES),
      },
      {
        path: '',
        loadChildren: () =>
          import('./payments/payments.routes').then(m => m.PASSENGER_PAYMENTS_ROUTES),
      },
    ],
  },
  {
    path: 'driver',
    canActivate: [authGuard, roleGuard('DRIVER')],
    loadComponent: () => import('./core/layout/shell/shell').then(m => m.Shell),
    children: [
      {path: '', pathMatch: 'full', redirectTo: 'home'},
      {
        path: 'earnings',
        loadChildren: () =>
          import('./payments/payments.routes').then(m => m.DRIVER_EARNINGS_ROUTES),
      },
      {
        path: 'offers',
        loadChildren: () =>
          import('./trip-planning/trip-planning.routes').then(m => m.DRIVER_OFFERS_ROUTES),
      },
      {
        path: 'trips',
        loadChildren: () =>
          import('./trip-execution/trip-execution.routes').then(m => m.TRIP_EXECUTION_ROUTES),
      },
      {
        path: 'account',
        loadChildren: () => import('./iam/iam.routes').then(m => m.ACCOUNT_ROUTES),
      },
      {
        path: '',
        loadChildren: () =>
          import('./driver-management/driver-management.routes').then(
            m => m.DRIVER_MANAGEMENT_ROUTES,
          ),
      },
    ],
  },
  {
    path: 'seguimiento',
    loadChildren: () =>
      import('./trip-execution/trip-execution.routes').then(m => m.TRACKING_ROUTES),
  },
  {path: '**', redirectTo: ''},
];
