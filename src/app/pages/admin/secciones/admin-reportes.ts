import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  AdminReporte,
  ETIQUETA_ESTADO_REPORTE,
  ETIQUETA_TIPO_REPORTE,
  EstadoReporte,
} from '../../../../shared/models/admin.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { MtButton, MtEmptyState, MtModal, ToastService } from '../../../../shared/ui';

type Filtro = EstadoReporte | 'todos';

@Component({
  standalone: true,
  selector: 'app-admin-reportes',
  imports: [DatePipe, MtButton, MtEmptyState, MtModal],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    <div class="filtros" role="group" aria-label="Filtrar reportes">
      @for (f of filtros; track f.id) {
        <button type="button" [class.activo]="filtro() === f.id" (click)="elegir(f.id)">{{ f.label }}</button>
      }
    </div>

    @if (cargando()) {
      <p class="mt-muted">Cargando...</p>
    } @else {
      @for (r of reportes(); track r.id) {
        <article class="mt-card tarjeta">
          <header>
            <strong>{{ r.asunto }}</strong>
            <span class="chip chip--{{ r.estado }}">{{ estados[r.estado] }}</span>
          </header>
          <div class="mt-muted">
            {{ tipos[r.tipo] }} · {{ r.taller_nombre }} · {{ r.usuario_nombre || r.usuario_email }} · {{ r.created_at | date: 'dd/MM/yyyy HH:mm' }}
          </div>
          <p>{{ r.mensaje }}</p>
          @if (r.respuesta) {
            <div class="nota"><strong>Tu respuesta:</strong> {{ r.respuesta }}</div>
          }
          <div class="mt-actions"><mt-button variant="ghost" size="sm" (click)="abrir(r)">Atender</mt-button></div>
        </article>
      } @empty {
        <mt-empty-state title="Sin reportes" text="Cuando los usuarios envíen sugerencias o reportes aparecerán aquí." />
      }
    }

    <mt-modal [open]="actual() !== null" title="Atender reporte" (closed)="actual.set(null)">
      @if (actual(); as r) {
        <div class="mt-stack">
          <div>
            <strong>{{ r.asunto }}</strong>
            <p class="nota">{{ r.mensaje }}</p>
          </div>
          <label class="campo">
            Estado
            <select class="mt-search" [value]="estadoNuevo()" (change)="estadoNuevo.set($any($event.target).value)">
              @for (e of listaEstados; track e) {
                <option [value]="e" [selected]="e === estadoNuevo()">{{ estados[e] }}</option>
              }
            </select>
          </label>
          <label class="campo">
            Respuesta para el usuario (opcional)
            <textarea class="mt-search" rows="4" maxlength="1000" [value]="respuesta()" (input)="respuesta.set($any($event.target).value)"></textarea>
          </label>
          <div class="mt-actions">
            <mt-button variant="ghost" (click)="actual.set(null)">Cancelar</mt-button>
            <mt-button [loading]="guardando()" (click)="guardar()">Guardar</mt-button>
          </div>
        </div>
      }
    </mt-modal>
  `,
})
export class AdminReportesSeccion {
  private svc = inject(AdminService);
  private toast = inject(ToastService);

  readonly estados = ETIQUETA_ESTADO_REPORTE;
  readonly tipos = ETIQUETA_TIPO_REPORTE;
  readonly listaEstados: EstadoReporte[] = ['nuevo', 'en_revision', 'resuelto', 'descartado'];
  readonly filtros: { id: Filtro; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'nuevo', label: 'Nuevos' },
    { id: 'en_revision', label: 'En revisión' },
    { id: 'resuelto', label: 'Resueltos' },
    { id: 'descartado', label: 'Descartados' },
  ];

  reportes = signal<AdminReporte[]>([]);
  filtro = signal<Filtro>('todos');
  cargando = signal(true);
  error = signal<string | null>(null);
  actual = signal<AdminReporte | null>(null);
  estadoNuevo = signal<EstadoReporte>('en_revision');
  respuesta = signal('');
  guardando = signal(false);

  constructor() {
    void this.cargar();
  }

  elegir(f: Filtro): void {
    this.filtro.set(f);
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const f = this.filtro();
      this.reportes.set(await this.svc.reportes(f === 'todos' ? null : f));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar los reportes');
    } finally {
      this.cargando.set(false);
    }
  }

  abrir(r: AdminReporte): void {
    this.actual.set(r);
    this.estadoNuevo.set(r.estado === 'nuevo' ? 'en_revision' : r.estado);
    this.respuesta.set(r.respuesta ?? '');
  }

  async guardar(): Promise<void> {
    const r = this.actual();
    if (!r) return;
    this.guardando.set(true);
    try {
      await this.svc.actualizarReporte(r.id, this.estadoNuevo(), this.respuesta().trim());
      this.toast.success('Reporte actualizado');
      this.actual.set(null);
      await this.cargar();
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo actualizar el reporte');
    } finally {
      this.guardando.set(false);
    }
  }
}
