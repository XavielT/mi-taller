import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { AdminMetricas, AdminResumen } from '../../../../shared/models/admin.model';
import { AdminService } from '../../../../shared/services/admin.service';
import { MtButton } from '../../../../shared/ui';

@Component({
  standalone: true,
  selector: 'app-admin-resumen',
  imports: [CurrencyPipe, DatePipe, MtButton],
  styleUrls: ['./secciones.scss'],
  template: `
    @if (error(); as msg) {
      <div class="mt-error" role="alert">{{ msg }}</div>
    }
    @if (resumen(); as r) {
      @if (metricas(); as m) {
        <section class="kpis" aria-label="Indicadores">
          <div class="mt-card kpi">
            <span class="kpi__label">Ingreso mensual (MRR)</span>
            <strong>{{ m.mrr | currency: 'DOP' : 'symbol-narrow' }}</strong>
            <span class="kpi__sub">Planes activos de talleres activos</span>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Talleres</span>
            <strong>{{ r.talleres }}</strong>
            <span class="kpi__sub">{{ r.talleres_activos }} activos · {{ m.talleres_nuevos_30d }} nuevos en 30 días</span>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Con actividad (30 días)</span>
            <strong>{{ m.talleres_con_actividad_30d }}</strong>
            <span class="kpi__sub">Talleres que crearon órdenes</span>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Usuarios</span>
            <strong>{{ r.usuarios }}</strong>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Órdenes del mes</span>
            <strong>{{ r.ordenes_mes }}</strong>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Facturado del mes</span>
            <strong>{{ r.facturado_mes | currency: 'DOP' : 'symbol-narrow' }}</strong>
            <span class="kpi__sub">Lo que facturan los talleres</span>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Reportes nuevos</span>
            <strong>{{ m.reportes_nuevos }}</strong>
            <span class="kpi__sub">Sin atender</span>
          </div>
          <div class="mt-card kpi">
            <span class="kpi__label">Suscripciones por plan</span>
            @for (p of porPlan(); track p[0]) {
              <span class="kpi__sub">{{ p[0] }}: {{ p[1] }}</span>
            } @empty {
              <span class="kpi__sub">Sin suscripciones</span>
            }
          </div>
        </section>

        <div class="mt-card">
          <h3 class="seccion" style="margin-top: 0">Últimos 6 meses</h3>
          <div class="barras" role="img" aria-label="Talleres nuevos y órdenes por mes">
            @for (s of m.serie; track s.mes) {
              <div class="barras__col">
                <div class="barras__par">
                  <div class="barra" [style.height.%]="alto(s.talleres_nuevos, maxNuevos())" [title]="s.talleres_nuevos + ' talleres nuevos'"></div>
                  <div class="barra barra--b" [style.height.%]="alto(s.ordenes, maxOrdenes())" [title]="s.ordenes + ' órdenes'"></div>
                </div>
                <span>{{ s.mes.slice(5) }}/{{ s.mes.slice(2, 4) }}</span>
              </div>
            }
          </div>
          <div class="leyenda"><span><i></i>Talleres nuevos</span><span><i class="b"></i>Órdenes creadas</span></div>
        </div>

        <h3 class="seccion">Talleres en riesgo</h3>
        <div class="mt-card">
          <p class="mt-muted" style="margin-top: 0">Activos, con más de 14 días, sin órdenes nuevas en los últimos 14 días. Conviene escribirles.</p>
          <ul class="lista">
            @for (t of m.en_riesgo; track t.id) {
              <li>
                <span>
                  <strong>{{ t.nombre }}</strong>
                  <span class="mt-muted"> · {{ t.ultima_orden ? 'última orden ' + (t.ultima_orden | date: 'dd/MM/yyyy') : 'nunca ha creado una orden' }}</span>
                </span>
                <mt-button variant="ghost" size="sm" (click)="verTaller.emit(t.id)">Ver taller</mt-button>
              </li>
            } @empty {
              <li class="mt-muted">Ningún taller en riesgo.</li>
            }
          </ul>
        </div>
      }
    } @else if (!error()) {
      <p class="mt-muted">Cargando...</p>
    }
  `,
})
export class AdminResumenSeccion {
  private svc = inject(AdminService);

  verTaller = output<string>();

  resumen = signal<AdminResumen | null>(null);
  metricas = signal<AdminMetricas | null>(null);
  error = signal<string | null>(null);

  readonly porPlan = computed(() => Object.entries(this.resumen()?.por_plan ?? {}));
  readonly maxNuevos = computed(() => Math.max(1, ...(this.metricas()?.serie ?? []).map((s) => s.talleres_nuevos)));
  readonly maxOrdenes = computed(() => Math.max(1, ...(this.metricas()?.serie ?? []).map((s) => s.ordenes)));

  constructor() {
    void this.cargar();
  }

  alto(valor: number, max: number): number {
    return Math.max(2, Math.round((valor / max) * 100));
  }

  private async cargar(): Promise<void> {
    try {
      const [resumen, metricas] = await Promise.all([this.svc.resumen(), this.svc.metricas()]);
      this.resumen.set(resumen);
      this.metricas.set(metricas);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo cargar el resumen');
    }
  }
}
