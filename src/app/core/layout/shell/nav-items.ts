import {Role} from '../../../iam/model/auth.model';

export interface NavItem {
  label: string;
  icon: string;
  link: string;
  /** Highlight only on an exact URL match (for links that prefix others). */
  exact?: boolean;
}

/** Side menu entries per role. ADMIN does not use this app. */
export const NAV_ITEMS: Partial<Record<Role, readonly NavItem[]>> = {
  PASSENGER: [
    {label: 'Inicio', icon: 'home', link: '/passenger/home'},
    {label: 'Programar viaje', icon: 'search', link: '/passenger/trip-requests/new'},
    {label: 'Mis solicitudes', icon: 'route', link: '/passenger/trip-requests', exact: true},
    {label: 'Mis reservas', icon: 'event_seat', link: '/passenger/bookings'},
    {label: 'Tarjetas', icon: 'credit_card', link: '/passenger/payment-methods'},
    {label: 'Mis pagos', icon: 'payments', link: '/passenger/payments'},
    {label: 'Quiero ser conductor', icon: 'directions_car', link: '/passenger/become-driver'},
    {label: 'Mi cuenta', icon: 'manage_accounts', link: '/passenger/account'},
  ],
  DRIVER: [
    {label: 'Inicio', icon: 'home', link: '/driver/home'},
    {label: 'Mis salidas', icon: 'route', link: '/driver/offers'},
    {label: 'Mis viajes', icon: 'calendar_month', link: '/driver/trips'},
    {label: 'Horario habitual', icon: 'schedule', link: '/driver/availability'},
    {label: 'Documentos', icon: 'description', link: '/driver/documents'},
    {label: 'Vehículos', icon: 'directions_car', link: '/driver/vehicles'},
    {label: 'Ganancias', icon: 'payments', link: '/driver/earnings'},
    {label: 'Mi cuenta', icon: 'manage_accounts', link: '/driver/account'},
  ],
};

/** Role shown under the brand and the user name. */
export const ROLE_LABELS: Partial<Record<Role, string>> = {
  PASSENGER: 'Pasajero',
  DRIVER: 'Conductor',
};
