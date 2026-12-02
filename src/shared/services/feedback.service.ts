import { Injectable, inject } from '@angular/core';
import { Anuncio, Reporte, SoporteActivo, TipoReporte } from '../models/admin.model';
import { aError } from './supabase-error';
import { SupabaseService } from './supabase.service';

/** Lado del usuario del taller: enviar reportes/sugerencias, ver sus respuestas y leer los anuncios de la plataforma. */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly client = inject(SupabaseService).client;

  async enviar(tallerId: string, tipo: TipoReporte, asunto: string, mensaje: string): Promise<void> {
    const { error } = await this.client.rpc('enviar_reporte', { p_taller: tallerId, p_tipo: tipo, p_asunto: asunto, p_mensaje: mensaje });
    if (error) throw aError(error, 'No se pudo enviar el reporte');
  }

  async misReportes(): Promise<Reporte[]> {
    const { data, error } = await this.client.from('reportes').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) throw aError(error, 'No se pudieron cargar tus reportes');
    return (data ?? []) as Reporte[];
  }

  async anuncios(): Promise<Anuncio[]> {
    const { data, error } = await this.client.from('anuncios').select('*').order('created_at', { ascending: false }).limit(5);
    if (error) throw aError(error, 'No se pudieron cargar los anuncios');
    return (data ?? []) as Anuncio[];
  }

  /** Sesión de soporte abierta por este usuario (solo existe para administradores de la plataforma). */
  async soporteActivo(): Promise<SoporteActivo | null> {
    const { data, error } = await this.client.rpc('soporte_activo');
    if (error) return null;
    return (data as SoporteActivo | null) ?? null;
  }
}
