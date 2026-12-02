import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AdminUsuario } from '../../../../shared/models/admin.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { MtCell, MtEmptyState, MtTable } from '../../../../shared/ui';
import type { MtColumn } from '../../../../shared/ui';

@Component({
  standalone: true,
  selector: 'app-admin-usuarios',
  imports: [DatePipe, MtCell, MtEmptyState, MtTable],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    <div class="mt-toolbar">
      <input
        class="mt-search"
        type="search"
        placeholder="Buscar por nombre o correo..."
        aria-label="Buscar usuarios"
        [value]="busqueda()"
        (input)="busqueda.set($any($event.target).value)"
      />
    </div>
    <mt-table [columns]="columnas" [rows]="filtrados()" [loading]="cargando()">
      <ng-template mtCell="nombre" let-row>
        <strong>{{ row.nombre || 'Sin nombre' }}</strong>
        <div class="mt-muted">{{ row.email }}</div>
      </ng-template>
      <ng-template mtCell="roles" let-row>{{ row.roles || '—' }}</ng-template>
      <ng-template mtCell="creado" let-row>{{ row.creado | date: 'dd/MM/yyyy' }}</ng-template>
      <ng-template mtCell="ultimo_acceso" let-row>{{ row.ultimo_acceso ? (row.ultimo_acceso | date: 'dd/MM/yyyy HH:mm') : 'Nunca' }}</ng-template>
      <div empty>
        <mt-empty-state title="Sin usuarios" text="Aquí aparecen quienes pertenecen a un taller de Mi Taller." />
      </div>
    </mt-table>
  `,
})
export class AdminUsuariosSeccion {
  private svc = inject(AdminService);

  readonly columnas: MtColumn[] = [
    { key: 'nombre', label: 'Usuario' },
    { key: 'roles', label: 'Roles' },
    { key: 'talleres', label: 'Talleres', align: 'right' },
    { key: 'creado', label: 'Registro' },
    { key: 'ultimo_acceso', label: 'Último acceso' },
  ];

  usuarios = signal<AdminUsuario[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');

  readonly filtrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    return this.usuarios().filter((u) => !q || [u.nombre, u.email].some((v) => (v ?? '').toLowerCase().includes(q)));
  });

  constructor() {
    void this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.usuarios.set(await this.svc.usuarios());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar los usuarios');
    } finally {
      this.cargando.set(false);
    }
  }
}
