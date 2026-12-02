import { Injectable, inject } from '@angular/core';
import {
  AdminAuditoria,
  AdminDetalleTaller,
  AdminMetricas,
  AdminReporte,
  AdminResumen,
  AdminTaller,
  AdminUsuario,
  Anuncio,
  EstadoReporte,
  SoporteActivo,
} from '../models/admin.model';
import { LimitesPlan, Plan } from '../models/plan.model';
import { aError } from './supabase-error';
import { SupabaseService } from './supabase.service';

/** Acciones del administrador de la plataforma; cada RPC vuelve a validar el permiso en la base de datos. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly client = inject(SupabaseService).client;

  private async rpc<T>(nombre: string, args: Record<string, unknown> | undefined, mensaje: string): Promise<T> {
    const { data, error } = await this.client.rpc(nombre, args);
    if (error) throw aError(error, mensaje);
    return data as T;
  }

  resumen(): Promise<AdminResumen> {
    return this.rpc('admin_resumen', undefined, 'No se pudo cargar el resumen');
  }

  metricas(): Promise<AdminMetricas> {
    return this.rpc('admin_metricas', undefined, 'No se pudieron cargar las métricas');
  }

  async talleres(): Promise<AdminTaller[]> {
    return (await this.rpc<AdminTaller[] | null>('admin_listar_talleres', undefined, 'No se pudieron cargar los talleres')) ?? [];
  }

  detalleTaller(tallerId: string): Promise<AdminDetalleTaller> {
    return this.rpc('admin_detalle_taller', { p_taller: tallerId }, 'No se pudo cargar el taller');
  }

  async usuarios(): Promise<AdminUsuario[]> {
    return (await this.rpc<AdminUsuario[] | null>('admin_listar_usuarios', undefined, 'No se pudieron cargar los usuarios')) ?? [];
  }

  /** Planes disponibles para asignar a un taller. */
  async planes(): Promise<Plan[]> {
    const { data, error } = await this.client.from('planes').select('*').eq('activo', true).order('precio_mensual');
    if (error) throw aError(error, 'No se pudieron cargar los planes');
    return (data ?? []) as Plan[];
  }

  /** Todos los planes, incluso los desactivados (pantalla de planes). */
  async planesTodos(): Promise<Plan[]> {
    const { data, error } = await this.client.from('planes').select('*').order('precio_mensual');
    if (error) throw aError(error, 'No se pudieron cargar los planes');
    return (data ?? []) as Plan[];
  }

  async editarPlan(plan: { id: string; nombre: string; precio_mensual: number; limites: LimitesPlan | null; activo: boolean }): Promise<void> {
    await this.rpc(
      'admin_editar_plan',
      { p_plan: plan.id, p_nombre: plan.nombre, p_precio: plan.precio_mensual, p_limites: plan.limites, p_activo: plan.activo },
      'No se pudo guardar el plan',
    );
  }

  async cambiarPlan(tallerId: string, planId: string): Promise<void> {
    await this.rpc('admin_cambiar_plan', { p_taller: tallerId, p_plan: planId }, 'No se pudo cambiar el plan');
  }

  async activarTaller(tallerId: string, activo: boolean): Promise<void> {
    await this.rpc('admin_activar_taller', { p_taller: tallerId, p_activo: activo }, 'No se pudo actualizar el taller');
  }

  async agregarNota(tallerId: string, nota: string): Promise<void> {
    await this.rpc('admin_agregar_nota', { p_taller: tallerId, p_nota: nota }, 'No se pudo guardar la nota');
  }

  async auditoria(accion: string | null, limite = 200): Promise<AdminAuditoria[]> {
    return (
      (await this.rpc<AdminAuditoria[] | null>('admin_auditoria_listar', { p_limite: limite, p_accion: accion }, 'No se pudo cargar la auditoría')) ?? []
    );
  }

  async reportes(estado: EstadoReporte | null): Promise<AdminReporte[]> {
    return (await this.rpc<AdminReporte[] | null>('admin_listar_reportes', { p_estado: estado }, 'No se pudieron cargar los reportes')) ?? [];
  }

  async actualizarReporte(id: string, estado: EstadoReporte, respuesta: string): Promise<void> {
    await this.rpc('admin_actualizar_reporte', { p_id: id, p_estado: estado, p_respuesta: respuesta }, 'No se pudo actualizar el reporte');
  }

  async anuncios(): Promise<Anuncio[]> {
    return (await this.rpc<Anuncio[] | null>('admin_listar_anuncios', undefined, 'No se pudieron cargar los anuncios')) ?? [];
  }

  async guardarAnuncio(a: { id: string | null; mensaje: string; tipo: 'info' | 'aviso'; activo: boolean; hasta: string | null }): Promise<void> {
    await this.rpc(
      'admin_guardar_anuncio',
      { p_id: a.id, p_mensaje: a.mensaje, p_tipo: a.tipo, p_activo: a.activo, p_hasta: a.hasta },
      'No se pudo guardar el anuncio',
    );
  }

  iniciarSoporte(tallerId: string, motivo: string): Promise<SoporteActivo> {
    return this.rpc('admin_iniciar_soporte', { p_taller: tallerId, p_motivo: motivo }, 'No se pudo iniciar la sesión de soporte');
  }

  async terminarSoporte(): Promise<void> {
    await this.rpc('admin_terminar_soporte', undefined, 'No se pudo cerrar la sesión de soporte');
  }
}
