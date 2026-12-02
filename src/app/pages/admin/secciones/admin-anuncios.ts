import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Anuncio } from '../../../../shared/models/admin.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { MtButton, MtEmptyState, MtModal, ToastService } from '../../../../shared/ui';

/** yyyy-MM-ddTHH:mm local para un <input type="datetime-local">. */
function aLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

@Component({
  standalone: true,
  selector: 'app-admin-anuncios',
  imports: [DatePipe, MtButton, MtEmptyState, MtModal],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    <div class="mt-toolbar">
      <p class="mt-muted" style="flex: 1; margin: 0">Los anuncios activos se muestran como una franja en la parte superior de todos los talleres.</p>
      <mt-button (click)="nuevo()">Nuevo anuncio</mt-button>
    </div>

    @if (cargando()) {
      <p class="mt-muted">Cargando...</p>
    } @else {
      @for (a of anuncios(); track a.id) {
        <article class="mt-card tarjeta">
          <header>
            <strong>{{ a.mensaje }}</strong>
            <span class="chip" [class.chip--ok]="a.activo" [class.chip--off]="!a.activo">{{ a.activo ? 'Activo' : 'Apagado' }}</span>
          </header>
          <div class="mt-muted">
            {{ a.tipo === 'aviso' ? 'Aviso' : 'Información' }} · creado {{ a.created_at | date: 'dd/MM/yyyy' }}
            @if (a.hasta) {
              · hasta {{ a.hasta | date: 'dd/MM/yyyy HH:mm' }}
            }
          </div>
          <div class="mt-actions">
            <mt-button variant="ghost" size="sm" (click)="alternar(a)">{{ a.activo ? 'Apagar' : 'Encender' }}</mt-button>
            <mt-button variant="ghost" size="sm" (click)="editar(a)">Editar</mt-button>
          </div>
        </article>
      } @empty {
        <mt-empty-state title="Sin anuncios" text="Crea uno para avisar de mantenimientos o novedades a todos los talleres." />
      }
    }

    <mt-modal [open]="abierto()" [title]="id() ? 'Editar anuncio' : 'Nuevo anuncio'" (closed)="abierto.set(false)">
      <div class="mt-stack">
        <label class="campo">
          Mensaje (máximo 300 caracteres)
          <textarea class="mt-search" rows="3" maxlength="300" [value]="mensaje()" (input)="mensaje.set($any($event.target).value)"></textarea>
        </label>
        <div class="mt-grid-2">
          <label class="campo">
            Tipo
            <select class="mt-search" [value]="tipo()" (change)="tipo.set($any($event.target).value)">
              <option value="info" [selected]="tipo() === 'info'">Información</option>
              <option value="aviso" [selected]="tipo() === 'aviso'">Aviso importante</option>
            </select>
          </label>
          <label class="campo">
            Mostrar hasta (opcional)
            <input class="mt-search" type="datetime-local" [value]="hasta()" (input)="hasta.set($any($event.target).value)" />
          </label>
        </div>
        <label class="fila">
          <input type="checkbox" [checked]="activo()" (change)="activo.set($any($event.target).checked)" />
          Activo (visible para los talleres)
        </label>
        <div class="mt-actions">
          <mt-button variant="ghost" (click)="abierto.set(false)">Cancelar</mt-button>
          <mt-button [loading]="guardando()" [disabled]="mensaje().trim().length === 0" (click)="guardar()">Guardar</mt-button>
        </div>
      </div>
    </mt-modal>
  `,
})
export class AdminAnunciosSeccion {
  private svc = inject(AdminService);
  private toast = inject(ToastService);

  anuncios = signal<Anuncio[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);

  abierto = signal(false);
  guardando = signal(false);
  id = signal<string | null>(null);
  mensaje = signal('');
  tipo = signal<'info' | 'aviso'>('info');
  hasta = signal('');
  activo = signal(true);

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      this.anuncios.set(await this.svc.anuncios());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar los anuncios');
    } finally {
      this.cargando.set(false);
    }
  }

  nuevo(): void {
    this.id.set(null);
    this.mensaje.set('');
    this.tipo.set('info');
    this.hasta.set('');
    this.activo.set(true);
    this.abierto.set(true);
  }

  editar(a: Anuncio): void {
    this.id.set(a.id);
    this.mensaje.set(a.mensaje);
    this.tipo.set(a.tipo);
    this.hasta.set(aLocal(a.hasta));
    this.activo.set(a.activo);
    this.abierto.set(true);
  }

  async alternar(a: Anuncio): Promise<void> {
    await this.enviar({ id: a.id, mensaje: a.mensaje, tipo: a.tipo, activo: !a.activo, hasta: a.hasta });
  }

  async guardar(): Promise<void> {
    const hasta = this.hasta() ? new Date(this.hasta()).toISOString() : null;
    this.guardando.set(true);
    const ok = await this.enviar({ id: this.id(), mensaje: this.mensaje().trim(), tipo: this.tipo(), activo: this.activo(), hasta });
    this.guardando.set(false);
    if (ok) this.abierto.set(false);
  }

  private async enviar(a: { id: string | null; mensaje: string; tipo: 'info' | 'aviso'; activo: boolean; hasta: string | null }): Promise<boolean> {
    try {
      await this.svc.guardarAnuncio(a);
      this.toast.success('Anuncio guardado');
      await this.cargar();
      return true;
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo guardar el anuncio');
      return false;
    }
  }
}
