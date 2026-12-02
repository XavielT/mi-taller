import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { AdminAuditoria } from '../../../../shared/models/admin.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { MtCell, MtEmptyState, MtTable } from '../../../../shared/ui';
import type { MtColumn } from '../../../../shared/ui';

const ETIQUETAS: Record<string, string> = {
  soporte_inicio: 'Entró a un taller (soporte)',
  soporte_fin: 'Salió de un taller (soporte)',
  plan_cambiado: 'Cambió el plan de un taller',
  plan_editado: 'Editó un plan',
  taller_suspendido: 'Suspendió un taller',
  taller_reactivado: 'Reactivó un taller',
  nota_agregada: 'Agregó una nota',
  anuncio_creado: 'Creó un anuncio',
  anuncio_editado: 'Editó un anuncio',
  reporte_actualizado: 'Atendió un reporte',
};

@Component({
  standalone: true,
  selector: 'app-admin-auditoria',
  imports: [DatePipe, MtCell, MtEmptyState, MtTable],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    <div class="mt-toolbar">
      <select class="mt-search plan" aria-label="Filtrar por acción" (change)="filtrar($any($event.target).value)">
        <option value="">Todas las acciones</option>
        @for (e of etiquetas; track e[0]) {
          <option [value]="e[0]">{{ e[1] }}</option>
        }
      </select>
      <span class="mt-muted">Últimas 200 acciones de los administradores.</span>
    </div>
    <mt-table [columns]="columnas" [rows]="filas()" [loading]="cargando()">
      <ng-template mtCell="fecha" let-row>{{ row.created_at | date: 'dd/MM/yyyy HH:mm' }}</ng-template>
      <ng-template mtCell="admin" let-row>{{ row.admin_email || '—' }}</ng-template>
      <ng-template mtCell="accion" let-row>{{ etiqueta(row.accion) }}</ng-template>
      <ng-template mtCell="taller" let-row>{{ row.taller_nombre || '—' }}</ng-template>
      <ng-template mtCell="detalle" let-row><span class="mt-muted">{{ resumen(row) }}</span></ng-template>
      <div empty>
        <mt-empty-state title="Sin acciones" text="Aquí queda el registro de lo que hacen los administradores." />
      </div>
    </mt-table>
  `,
})
export class AdminAuditoriaSeccion {
  private svc = inject(AdminService);

  readonly etiquetas = Object.entries(ETIQUETAS);
  readonly columnas: MtColumn[] = [
    { key: 'fecha', label: 'Fecha' },
    { key: 'admin', label: 'Administrador' },
    { key: 'accion', label: 'Acción' },
    { key: 'taller', label: 'Taller' },
    { key: 'detalle', label: 'Detalle' },
  ];

  filas = signal<AdminAuditoria[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);

  constructor() {
    void this.cargar(null);
  }

  etiqueta(accion: string): string {
    return ETIQUETAS[accion] ?? accion;
  }

  /** Una línea legible con lo más útil del detalle (motivo, plan anterior y nuevo...). */
  resumen(f: AdminAuditoria): string {
    const d = f.detalle ?? {};
    if (typeof d['motivo'] === 'string') return d['motivo'];
    if (typeof d['a'] === 'string') return `${d['de'] ?? '—'} → ${d['a']}`;
    if (typeof d['plan'] === 'string') return `Plan ${d['plan']}`;
    if (typeof d['mensaje'] === 'string') return d['mensaje'];
    if (typeof d['estado'] === 'string') return `Estado: ${d['estado']}`;
    return '';
  }

  filtrar(accion: string): void {
    void this.cargar(accion || null);
  }

  private async cargar(accion: string | null): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.filas.set(await this.svc.auditoria(accion));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo cargar la auditoría');
    } finally {
      this.cargando.set(false);
    }
  }
}
