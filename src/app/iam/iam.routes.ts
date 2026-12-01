import {Routes} from '@angular/router';
import {challengeGuard, guestGuard} from '../core/guards/auth.guards';

/** Public IAM routes (Driver Management service: /auth, /users). */
export const IAM_ROUTES: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · ShareWay',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login-page/login-page').then(m => m.LoginPage),
  },
  {
    path: 'register',
    title: 'Crear cuenta · ShareWay',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/register-page/register-page').then(m => m.RegisterPage),
  },
  {
    // Not guest-only: a passenger who just became a driver logs in again here.
    path: 'verify',
    title: 'Verifica tu código · ShareWay',
    canActivate: [challengeGuard],
    loadComponent: () => import('./pages/verify-page/verify-page').then(m => m.VerifyPage),
  },
];

/** Mounted under /passenger and /driver: "Mi cuenta" (US-36). */
export const ACCOUNT_ROUTES: Routes = [
  {
    path: '',
    title: 'Mi cuenta · ShareWay',
    loadComponent: () => import('./pages/account-page/account-page').then(m => m.AccountPage),
  },
];
