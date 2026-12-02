import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Plan } from '../../../../shared/models/plan.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { MtButton, MtCell, MtModal, MtTable, ToastService } from '../../../../shared/ui';
import type { MtColumn } from '../../../../shared/ui';

@Component({
  standalone: true,
  selector: 'app-admin-planes',
  imports: [CurrencyPipe, MtButton, MtCell, MtModal, MtTable],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    <p class="mt-muted">Los cambios de precio y límites aplican de inmediato a todos los talleres con ese plan. Cada cambio queda en la auditoría.</p>
    <mt-table [columns]="columnas" [rows]="planes()" [loading]="cargando()">
      <ng-template mtCell="nombre" let-row>
        <strong>{{ row.nombre }}</strong>
        <div class="mt-muted">{{ row.id }}</div>
      </ng-template>
      <ng-template mtCell="precio" let-row>{{ row.precio_mensual | currency: 'DOP' : 'symbol-narrow' }}</ng-template>
      <ng-template mtCell="limites" let-row>
        @if (row.limites) {
          {{ row.limites.usuarios }} usuarios · {{ row.limites.sucursales }} sucursales · {{ row.limites.ordenes_mes }} órdenes/mes
        } @else {
          Sin límites
        }
      </ng-template>
      <ng-template mtCell="estado" let-row>
        <span class="chip" [class.chip--off]="!row.activo">{{ row.activo ? 'Activo' : 'Desactivado' }}</span>
      </ng-template>
      <ng-template mtCell="acciones" let-row>
        <mt-button variant="ghost" size="sm" (click)="editar(row)">Editar</mt-button>
      </ng-template>
    </mt-table>

    <mt-modal [open]="actual() !== null" [title]="'Editar plan ' + (actual()?.nombre ?? '')" (closed)="actual.set(null)">
      <div class="mt-stack">
        <label class="campo">
          Nombre
          <input class="mt-search" type="text" maxlength="40" [value]="nombre()" (input)="nombre.set($any($event.target).value)" />
        </label>
        <label class="campo">
          Precio mensual (DOP)
          <input class="mt-search" type="number" min="0" step="0.01" [value]="precio()" (input)="precio.set($any($event.target).value)" />
        </label>
        <label class="fila">
          <input type="checkbox" [checked]="ilimitado()" (change)="ilimitado.set($any($event.target).checked)" />
          Sin límites
        </label>
        @if (!ilimitado()) {
          <div class="mt-grid-2">
            <label class="campo">
              Usuarios
              <input class="mt-search" type="number" min="1" [value]="usuarios()" (input)="usuarios.set($any($event.target).value)" />
            </label>
            <label class="campo">
              Sucursales
              <input class="mt-search" type="number" min="1" [value]="sucursales()" (input)="sucursales.set($any($event.target).value)" />
            </label>
            <label class="campo">
              Órdenes por mes
              <input class="mt-search" type="number" min="1" [value]="ordenes()" (input)="ordenes.set($any($event.target).value)" />
            </label>
          </div>
        }
        <label class="fila">
          <input type="checkbox" [checked]="activo()" (change)="activo.set($any($event.target).checked)" />
          Disponible para asignar a talleres
        </label>
        <div class="mt-actions">
          <mt-button variant="ghost" (click)="actual.set(null)">Cancelar</mt-button>
          <mt-button [loading]="guardando()" (click)="guardar()">Guardar</mt-button>
        </div>
      </div>
    </mt-modal>
  `,
})
export class AdminPlanesSeccion {
  private svc = inject(AdminService);
  private toast = inject(ToastService);

  readonly columnas: MtColumn[] = [
    { key: 'nombre', label: 'Plan' },
    { key: 'precio', label: 'Precio mensual', align: 'right' },
    { key: 'limites', label: 'Límites' },
    { key: 'estado', label: 'Estado' },
    { key: 'acciones', label: '', align: 'right' },
  ];

  planes = signal<Plan[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  actual = signal<Plan | null>(null);
  guardando = signal(false);

  nombre = signal('');
  precio = signal('0');
  ilimitado = signal(false);
  usuarios = signal('1');
  sucursales = signal('1');
  ordenes = signal('1');
  activo = signal(true);

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      this.planes.set(await this.svc.planesTodos());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar los planes');
    } finally {
      this.cargando.set(false);
    }
  }

  editar(p: Plan): void {
    this.actual.set(p);
    this.nombre.set(p.nombre);
    this.precio.set(String(p.precio_mensual));
    this.ilimitado.set(!p.limites);
    this.usuarios.set(String(p.limites?.usuarios ?? 1));
    this.sucursales.set(String(p.limites?.sucursales ?? 1));
    this.ordenes.set(String(p.limites?.ordenes_mes ?? 1));
    this.activo.set(p.activo);
  }

  async guardar(): Promise<void> {
    const p = this.actual();
    if (!p) return;
    this.guardando.set(true);
    try {
      await this.svc.editarPlan({
        id: p.id,
        nombre: this.nombre().trim(),
        precio_mensual: Number(this.precio()),
        limites: this.ilimitado()
          ? null
          : {
              usuarios: Math.round(Number(this.usuarios())),
              sucursales: Math.round(Number(this.sucursales())),
              ordenes_mes: Math.round(Number(this.ordenes())),
            },
        activo: this.activo(),
      });
      this.toast.success('Plan actualizado');
      this.actual.set(null);
      await this.cargar();
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo guardar el plan');
    } finally {
      this.guardando.set(false);
    }
  }
}
