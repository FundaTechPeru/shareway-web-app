import {ChangeDetectionStrategy, Component} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {ButtonVariantDirective} from '../../../shared/components/button/button-variant';
import {PublicHeader} from '../../../shared/components/public-header/public-header';

/**
 * Provisional target of the "Descarga la app" buttons: the section of this
 * page that describes the mobile app. Replace it with the store URL once the
 * app is published.
 */
export const APP_DOWNLOAD_URL = '#app';

interface Feature {
  icon: string;
  title: string;
  text: string;
}

/** Public home page at `/` (logged-in users are sent to their home by guestGuard). */
@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, ButtonVariantDirective, PublicHeader],
  templateUrl: './landing-page.html',
  styleUrl: './landing-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingPage {
  protected readonly appUrl = APP_DOWNLOAD_URL;
  protected readonly year = new Date().getFullYear();

  protected readonly steps: readonly Feature[] = [
    {
      icon: 'calendar_month',
      title: 'Programa tu viaje',
      text: 'Elige origen, destino, fecha y la ventana de salida que te acomoda.',
    },
    {
      icon: 'route',
      title: 'Recibe propuestas',
      text: 'Te agrupamos con otros pasajeros y un conductor verificado que va hacia tu zona.',
    },
    {
      icon: 'check_circle',
      title: 'Reserva y viaja',
      text: 'Confirma tu asiento con la tarifa estimada y aborda con tu PIN o código QR.',
    },
  ];

  protected readonly passengerPoints: readonly string[] = [
    'Programa tus viajes con anticipación',
    'Conoce la tarifa estimada antes de reservar',
    'Paga con tarjeta al terminar el viaje',
  ];

  protected readonly driverPoints: readonly string[] = [
    'Publica tus salidas y acepta los grupos que te convienen',
    'Gestiona tus documentos y vehículos',
    'Revisa tus ganancias y liquidaciones',
  ];

  protected readonly safety: readonly Feature[] = [
    {
      icon: 'verified_user',
      title: 'Conductores verificados',
      text: 'Revisamos licencia, DNI, antecedentes y tarjeta de propiedad antes de habilitarlos.',
    },
    {
      icon: 'lock',
      title: 'Verificación en dos pasos',
      text: 'Protege tu cuenta con un código adicional al iniciar sesión.',
    },
    {
      icon: 'emergency',
      title: 'Emergencia en la app',
      text: 'Durante el viaje puedes enviar una alerta y compartir el seguimiento con tu contacto.',
    },
  ];
}
