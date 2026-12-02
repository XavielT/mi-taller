import { Component, computed, inject, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { InstalarService } from '../../services/instalar.service';
import { ToastService } from '../../ui';

/** Up to two initials from the user's name, falling back to the first letter of the email. */
export function iniciales(name?: string | null, email?: string | null): string {
  const fromName = (name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('');
  return (fromName || (email ?? '?')[0]).toUpperCase();
}

@Component({
  standalone: true,
  selector: 'app-header',
  imports: [],
  templateUrl: './header.html',
  styleUrls: ['./header.scss'],
})
export class Header {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  readonly instalarSvc = inject(InstalarService);

  busqueda = signal('');
  menuToggle = output<void>();
  menuAbierto = signal(false);

  readonly initials = computed(() => {
    return iniciales(this.auth.nombreUsuario(), this.auth.user()?.email);
  });

  /** Enter in the top bar opens the customers list with that search applied. */
  buscar(): void {
    const q = this.busqueda().trim();
    if (q) void this.router.navigate(['/home/recepcion/clientes'], { queryParams: { q } });
  }

  irPerfil(): void {
    this.menuAbierto.set(false);
    void this.router.navigate(['/home/perfil']);
  }

  async instalar(): Promise<void> {
    this.menuAbierto.set(false);
    if (this.instalarSvc.puedeInstalar()) {
      await this.instalarSvc.instalar();
      return;
    }
    this.toast.info('En iPhone: toca el botón Compartir de Safari y elige "Añadir a pantalla de inicio".');
  }

  irAyuda(): void {
    this.menuAbierto.set(false);
    void this.router.navigate(['/home/ayuda']);
  }

  logout(): void {
    this.menuAbierto.set(false);
    void this.auth.signOut();
  }
}
