import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdminDetalleTaller, AdminTaller } from '../../../../shared/models/admin.model';
import { Plan } from '../../../../shared/models/plan.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { TallerStore } from '../../../../shared/stores/taller.store';
import { MtButton, MtCell, MtEmptyState, MtModal, MtTable, ToastService } from '../../../../shared/ui';
import type { MtColumn } from '../../../../shared/ui';
import { aCsv, descargarArchivo } from '../../../../shared/utils/csv';

type Filtro = 'todos' | 'activos' | 'suspendidos' | 'riesgo';

@Component({
  standalone: true,
  selector: 'app-admin-talleres',
  imports: [DatePipe, MtButton, MtCell, MtEmptyState, MtModal, MtTable],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    <div class="mt-toolbar">
      <input
        class="mt-search"
        type="search"
        placeholder="Buscar por nombre, RNC o propietario..."
        aria-label="Buscar talleres"
        [value]="busqueda()"
        (input)="busqueda.set($any($event.target).value)"
      />
      <mt-button variant="ghost" (click)="exportar()">Exportar CSV</mt-button>
    </div>
    <div class="filtros" role="group" aria-label="Filtrar talleres">
      @for (f of filtros; track f.id) {
        <button type="button" [class.activo]="filtro() === f.id" (click)="filtro.set(f.id)">{{ f.label }}</button>
      }
    </div>

    <mt-table [columns]="columnas" [rows]="filtrados()" [loading]="cargando()">
      <ng-template mtCell="nombre" let-row>
        <strong>{{ row.nombre }}</strong>
        <div class="mt-muted">{{ row.rnc || 'Sin RNC' }} · creado {{ row.created_at | date: 'dd/MM/yyyy' }}</div>
      </ng-template>
      <ng-template mtCell="propietario" let-row>{{ row.propietario || '—' }}</ng-template>
      <ng-template mtCell="plan" let-row>
        <select class="mt-search plan" [attr.aria-label]="'Plan de ' + row.nombre" (change)="cambiarPlan(row, $any($event.target).value)">
          @for (p of planes(); track p.id) {
            <option [value]="p.id" [selected]="p.id === row.plan_id">{{ p.nombre }}</option>
          }
        </select>
      </ng-template>
      <ng-template mtCell="uso" let-row>
        {{ row.ordenes_mes }} órd. este mes
        <div class="mt-muted">{{ row.miembros }} miembros · {{ row.facturas }} facturas</div>
      </ng-template>
      <ng-template mtCell="estado" let-row>
        <span class="chip" [class.chip--off]="!row.activo">{{ row.activo ? 'Activo' : 'Suspendido' }}</span>
        @if (enRiesgo().has(row.id)) {
          <span class="chip chip--warn">En riesgo</span>
        }
      </ng-template>
      <ng-template mtCell="acciones" let-row>
        <mt-button variant="ghost" size="sm" (click)="abrir(row.id)">Ver</mt-button>
      </ng-template>
      <div empty>
        <mt-empty-state title="Sin talleres" text="No hay talleres con ese filtro." />
      </div>
    </mt-table>

    <mt-modal [open]="detalleAbierto()" [title]="detalle()?.taller?.nombre ?? 'Taller'" size="lg" (closed)="cerrar()">
      @if (cargandoDetalle()) {
        <p class="mt-muted">Cargando...</p>
      } @else if (detalle(); as d) {
        <div class="bloque">
          <span class="chip" [class.chip--off]="!d.taller.activo">{{ d.taller.activo ? 'Activo' : 'Suspendido' }}</span>
          <span class="mt-muted">
            {{ d.taller.rnc || 'Sin RNC' }} · {{ d.taller.telefono || 'sin teléfono' }} · {{ d.taller.email || 'sin correo' }} · creado
            {{ d.taller.created_at | date: 'dd/MM/yyyy' }}
          </span>
        </div>

        <div class="bloque">
          <h4>Uso{{ d.plan ? ' · plan ' + d.plan.nombre : '' }}</h4>
          <div class="uso">
            <div><strong>{{ d.uso.miembros }}{{ limite(d, 'usuarios') }}</strong><span>Usuarios</span></div>
            <div><strong>{{ d.uso.sucursales }}{{ limite(d, 'sucursales') }}</strong><span>Sucursales</span></div>
            <div><strong>{{ d.uso.ordenes_mes }}{{ limite(d, 'ordenes_mes') }}</strong><span>Órdenes este mes</span></div>
            <div><strong>{{ d.uso.ordenes }}</strong><span>Órdenes en total</span></div>
            <div><strong>{{ d.uso.clientes }}</strong><span>Clientes</span></div>
            <div><strong>{{ d.uso.facturas }}</strong><span>Facturas</span></div>
          </div>
          <p class="mt-muted">Última orden: {{ d.uso.ultima_orden ? (d.uso.ultima_orden | date: 'dd/MM/yyyy HH:mm') : 'nunca' }}</p>
        </div>

        <div class="bloque">
          <h4>Equipo</h4>
          <ul class="lista">
            @for (m of d.miembros; track m.email) {
              <li>
                <span>
                  <strong>{{ m.nombre || m.email }}</strong>
                  <span class="mt-muted"> · {{ m.email }}</span>
                </span>
                <span>
                  {{ m.rol }}{{ m.activo ? '' : ' (inactivo)' }}
                  <span class="mt-muted"> · {{ m.ultimo_acceso ? (m.ultimo_acceso | date: 'dd/MM/yy') : 'nunca entró' }}</span>
                </span>
              </li>
            }
          </ul>
        </div>

        <div class="bloque">
          <h4>Notas internas</h4>
          <div class="mt-stack">
            <textarea
              class="mt-search"
              rows="2"
              maxlength="1000"
              placeholder="Escribe una nota (solo la ve el equipo de la plataforma)"
              aria-label="Nueva nota"
              [value]="nota()"
              (input)="nota.set($any($event.target).value)"
            ></textarea>
            <div class="mt-actions">
              <mt-button size="sm" [loading]="guardandoNota()" (click)="guardarNota()">Agregar nota</mt-button>
            </div>
          </div>
          @for (n of d.notas; track n.id) {
            <div class="nota">{{ n.nota }}<div class="mt-muted">{{ n.autor }} · {{ n.created_at | date: 'dd/MM/yyyy HH:mm' }}</div></div>
          }
        </div>

        <div class="bloque">
          <h4>Historial de acciones</h4>
          <ul class="lista">
            @for (h of d.historial; track $index) {
              <li>
                <span>{{ h.accion }}</span>
                <span class="mt-muted">{{ h.admin }} · {{ h.created_at | date: 'dd/MM/yyyy HH:mm' }}</span>
              </li>
            } @empty {
              <li class="mt-muted">Sin acciones registradas.</li>
            }
          </ul>
        </div>

        @if (soporteAbierto()) {
          <div class="bloque mt-card">
            <h4>Entrar al taller como propietario</h4>
            <p class="mt-muted">
              Verás y podrás cambiar los datos reales de este taller durante 2 horas. El acceso queda registrado con tu motivo.
            </p>
            <div class="mt-stack">
              <input
                class="mt-search"
                type="text"
                maxlength="200"
                placeholder="Motivo (por ejemplo: ayuda con una factura)"
                aria-label="Motivo del acceso"
                [value]="motivo()"
                (input)="motivo.set($any($event.target).value)"
              />
              <div class="mt-actions">
                <mt-button variant="ghost" (click)="soporteAbierto.set(false)">Cancelar</mt-button>
                <mt-button [loading]="entrando()" [disabled]="motivo().trim().length < 5" (click)="entrar()">Entrar</mt-button>
              </div>
            </div>
          </div>
        }

        <div class="mt-actions">
          <mt-button variant="ghost" (click)="soporteAbierto.set(true)">Entrar como soporte</mt-button>
          <mt-button [variant]="d.taller.activo ? 'danger' : 'primary'" (click)="confirmando.set(true)">
            {{ d.taller.activo ? 'Suspender' : 'Reactivar' }}
          </mt-button>
        </div>
      }
    </mt-modal>

    <mt-modal [open]="confirmando()" [title]="detalle()?.taller?.activo ? 'Suspender taller' : 'Reactivar taller'" size="sm" (closed)="confirmando.set(false)">
      @if (detalle(); as d) {
        <p>
          @if (d.taller.activo) {
            ¿Suspender <strong>{{ d.taller.nombre }}</strong>? Sus {{ d.uso.miembros }} miembros no podrán entrar hasta que lo reactives. No se borra nada.
          } @else {
            ¿Reactivar <strong>{{ d.taller.nombre }}</strong>? Sus miembros recuperarán el acceso de inmediato.
          }
        </p>
        <div class="mt-actions">
          <mt-button variant="ghost" (click)="confirmando.set(false)">Cancelar</mt-button>
          <mt-button [variant]="d.taller.activo ? 'danger' : 'primary'" [loading]="guardando()" (click)="confirmar()">
            {{ d.taller.activo ? 'Suspender' : 'Reactivar' }}
          </mt-button>
        </div>
      }
    </mt-modal>
  `,
})
export class AdminTalleresSeccion {
  private svc = inject(AdminService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private store = inject(TallerStore);

  /** Id de un taller que debe abrirse al cargar (viene del resumen). */
  abrirId = input<string | null>(null);

  readonly filtros: { id: Filtro; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'activos', label: 'Activos' },
    { id: 'suspendidos', label: 'Suspendidos' },
    { id: 'riesgo', label: 'En riesgo' },
  ];
  readonly columnas: MtColumn[] = [
    { key: 'nombre', label: 'Taller' },
    { key: 'propietario', label: 'Propietario' },
    { key: 'plan', label: 'Plan' },
    { key: 'uso', label: 'Uso', align: 'right' },
    { key: 'estado', label: 'Estado' },
    { key: 'acciones', label: '', align: 'right' },
  ];

  talleres = signal<AdminTaller[]>([]);
  planes = signal<Plan[]>([]);
  enRiesgo = signal<Set<string>>(new Set());
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  filtro = signal<Filtro>('todos');

  detalleAbierto = signal(false);
  cargandoDetalle = signal(false);
  detalle = signal<AdminDetalleTaller | null>(null);
  nota = signal('');
  guardandoNota = signal(false);
  confirmando = signal(false);
  guardando = signal(false);
  soporteAbierto = signal(false);
  motivo = signal('');
  entrando = signal(false);

  readonly filtrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const f = this.filtro();
    const riesgo = this.enRiesgo();
    return this.talleres().filter((t) => {
      if (f === 'activos' && !t.activo) return false;
      if (f === 'suspendidos' && t.activo) return false;
      if (f === 'riesgo' && !riesgo.has(t.id)) return false;
      return !q || [t.nombre, t.rnc, t.propietario].some((v) => (v ?? '').toLowerCase().includes(q));
    });
  });

  constructor() {
    void this.cargar();
    effect(() => {
      const id = this.abrirId();
      if (id) void this.abrir(id);
    });
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [talleres, planes, metricas] = await Promise.all([this.svc.talleres(), this.svc.planes(), this.svc.metricas()]);
      this.talleres.set(talleres);
      this.planes.set(planes);
      this.enRiesgo.set(new Set(metricas.en_riesgo.map((t) => t.id)));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar los talleres');
    } finally {
      this.cargando.set(false);
    }
  }

  limite(d: AdminDetalleTaller, clave: 'usuarios' | 'sucursales' | 'ordenes_mes'): string {
    const l = d.plan?.limites?.[clave];
    return l ? ` / ${l}` : '';
  }

  async abrir(id: string): Promise<void> {
    this.detalleAbierto.set(true);
    this.cargandoDetalle.set(true);
    this.soporteAbierto.set(false);
    this.motivo.set('');
    this.nota.set('');
    try {
      this.detalle.set(await this.svc.detalleTaller(id));
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo cargar el taller');
      this.detalleAbierto.set(false);
    } finally {
      this.cargandoDetalle.set(false);
    }
  }

  cerrar(): void {
    this.detalleAbierto.set(false);
    this.confirmando.set(false);
  }

  async cambiarPlan(t: AdminTaller, planId: string): Promise<void> {
    if (planId === t.plan_id) return;
    try {
      await this.svc.cambiarPlan(t.id, planId);
      this.toast.success(`Plan de "${t.nombre}" actualizado`);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el plan');
    }
    await this.cargar();
  }

  async guardarNota(): Promise<void> {
    const d = this.detalle();
    const texto = this.nota().trim();
    if (!d || !texto) return;
    this.guardandoNota.set(true);
    try {
      await this.svc.agregarNota(d.taller.id, texto);
      this.nota.set('');
      this.detalle.set(await this.svc.detalleTaller(d.taller.id));
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo guardar la nota');
    } finally {
      this.guardandoNota.set(false);
    }
  }

  async confirmar(): Promise<void> {
    const d = this.detalle();
    if (!d) return;
    this.guardando.set(true);
    try {
      await this.svc.activarTaller(d.taller.id, !d.taller.activo);
      this.toast.success(d.taller.activo ? `"${d.taller.nombre}" fue suspendido` : `"${d.taller.nombre}" fue reactivado`);
      this.confirmando.set(false);
      this.detalle.set(await this.svc.detalleTaller(d.taller.id));
      await this.cargar();
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo actualizar el taller');
    } finally {
      this.guardando.set(false);
    }
  }

  async entrar(): Promise<void> {
    const d = this.detalle();
    if (!d) return;
    this.entrando.set(true);
    try {
      await this.svc.iniciarSoporte(d.taller.id, this.motivo().trim());
      await this.store.cargar(d.taller.id);
      await this.router.navigate(['/home']);
    } catch (e) {
      this.toast.error(e instanceof Error ? e.message : 'No se pudo entrar al taller');
    } finally {
      this.entrando.set(false);
    }
  }

  exportar(): void {
    const csv = aCsv(
      ['Taller', 'RNC', 'Propietario', 'Plan', 'Estado', 'Miembros', 'Órdenes del mes', 'Órdenes', 'Facturas', 'Creado'],
      this.filtrados().map((t) => [
        t.nombre,
        t.rnc,
        t.propietario,
        t.plan_nombre,
        t.activo ? 'Activo' : 'Suspendido',
        t.miembros,
        t.ordenes_mes,
        t.ordenes,
        t.facturas,
        t.created_at.slice(0, 10),
      ]),
    );
    descargarArchivo('talleres.csv', csv);
  }
}
