import { Injectable, computed, signal } from '@angular/core';

/** Evento no estándar de Chrome/Edge/Android que permite mostrar nuestro propio botón de instalar. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Instalación de la app (PWA): Android/Chrome usa el aviso del navegador; iPhone solo permite "Añadir a pantalla de inicio". */
@Injectable({ providedIn: 'root' })
export class InstalarService {
  private evento: BeforeInstallPromptEvent | null = null;

  private readonly yaInstalada = signal(this.enModoApp());
  private readonly hayAviso = signal(false);

  readonly esIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  /** Chrome/Android ofrece instalar con un clic. */
  readonly puedeInstalar = computed(() => this.hayAviso() && !this.yaInstalada());
  /** iPhone/iPad en Safari: hay que mostrar las instrucciones manuales. */
  readonly instruccionesIOS = computed(() => this.esIOS && !this.yaInstalada());
  readonly mostrar = computed(() => this.puedeInstalar() || this.instruccionesIOS());

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.evento = e as BeforeInstallPromptEvent;
      this.hayAviso.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.evento = null;
      this.hayAviso.set(false);
      this.yaInstalada.set(true);
    });
  }

  private enModoApp(): boolean {
    if (typeof window === 'undefined') return false;
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true;
  }

  /** Abre el aviso de instalación del navegador. Devuelve false si no hay uno disponible. */
  async instalar(): Promise<boolean> {
    const e = this.evento;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    this.evento = null;
    this.hayAviso.set(false);
    return outcome === 'accepted';
  }
}
