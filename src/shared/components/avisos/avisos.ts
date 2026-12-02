import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Anuncio } from '../../models/admin.model';
import { AdminService } from '../../services/admin.service';
import { FeedbackService } from '../../services/feedback.service';
import { TallerStore } from '../../stores/taller.store';
import { ToastService } from '../../ui';

/** Franjas superiores del panel de un taller: sesión de soporte (si la hay) y anuncios de la plataforma. */
@Component({
  standalone: true,
  selector: 'app-avisos',
  imports: [DatePipe],
  template: `
    @if (store.soporte(); as s) {
      <div class="franja franja--soporte" role="status">
        <span>
          <strong>Modo soporte:</strong> estás dentro de «{{ s.taller_nombre }}» como propietario. Todo lo que cambies es real.
          Termina {{ s.expira | date: 'HH:mm' }}.
        </span>
        <button type="button" [disabled]="saliendo()" (click)="salir()">{{ saliendo() ? 'Saliendo...' : 'Salir del taller' }}</button>
      </div>
    }
    @for (a of visibles(); track a.id) {
      <div class="franja" [class.franja--aviso]="a.tipo === 'aviso'" role="status">
        <span>{{ a.mensaje }}</span>
        <button type="button" aria-label="Ocultar anuncio" (click)="ocultar(a.id)">×</button>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .franja {
      display: flex; align-items: center; justify-content: space-between; gap: 1rem;
      padding: 0.55rem 1rem; font-size: 0.9rem; background: var(--input-bg); color: var(--text);
      border-bottom: 1px solid var(--borders);
    }
    .franja--aviso { background: #fff4d6; }
    .franja--soporte { background: var(--alert); color: var(--titles); border-bottom: none; }
    button {
      border: 1px solid currentColor; border-radius: var(--radius); background: transparent; color: inherit;
      padding: 0.2rem 0.7rem; cursor: pointer; font-family: var(--font-btns); white-space: nowrap;
    }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
  `,
})
export class Avisos {
  readonly store = inject(TallerStore);
  private feedback = inject(FeedbackService);
  private admin = inject(AdminService);
  private router = inject(Router);
  private toast = inject(ToastService);

  private anuncios = signal<Anuncio[]>([]);
  private ocultos = signal<string[]>([]);
  saliendo = signal(false);

  constructor() {
    void this.cargarAnuncios();
  }

  visibles(): Anuncio[] {
    const ocultos = this.ocultos();
    return this.anuncios().filter((a) => !ocultos.includes(a.id));
  }

  ocultar(id: string): void {
    this.ocultos.update((l) => [...l, id]);
  }

  private async cargarAnuncios(): Promise<void> {
    try {
      this.anuncios.set(await this.feedback.anuncios());
    } catch {
      // los anuncios son un extra: sin ellos la app sigue igual
    }
  }

  async salir(): Promise<void> {
    this.saliendo.set(true);
    try {
      await this.admin.terminarSoporte();
      this.store.soporte.set(null);
      await this.store.cargar();
      await this.router.navigate(['/admin']);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo salir del taller');
    } finally {
      this.saliendo.set(false);
    }
  }
}
