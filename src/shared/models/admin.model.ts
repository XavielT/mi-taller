/** Respuesta de la RPC `admin_resumen`. */
export interface AdminResumen {
  talleres: number;
  talleres_activos: number;
  usuarios: number;
  ordenes_mes: number;
  facturado_mes: number;
  /** Suscripciones activas por plan, p. ej. `{ gratis: 3, pro: 1 }`. */
  por_plan: Record<string, number>;
}

/** Fila de `admin_listar_talleres`. */
export interface AdminTaller {
  id: string;
  nombre: string;
  rnc: string | null;
  activo: boolean;
  plan_id: string | null;
  plan_nombre: string | null;
  miembros: number;
  ordenes: number;
  ordenes_mes: number;
  facturas: number;
  propietario: string | null;
  created_at: string;
}

/** Fila de `admin_listar_usuarios` (solo usuarios que pertenecen a Mi Taller). */
export interface AdminUsuario {
  user_id: string;
  email: string | null;
  nombre: string | null;
  creado: string;
  ultimo_acceso: string | null;
  talleres: number;
  roles: string | null;
}

/** Respuesta de `admin_metricas`. */
export interface AdminMetricas {
  /** Ingreso mensual recurrente: suma del precio de los planes con suscripción activa en talleres activos. */
  mrr: number;
  talleres_nuevos_30d: number;
  talleres_con_actividad_30d: number;
  reportes_nuevos: number;
  serie: { mes: string; talleres_nuevos: number; ordenes: number }[];
  /** Talleres activos de más de 14 días sin una orden nueva en los últimos 14 días. */
  en_riesgo: { id: string; nombre: string; ultima_orden: string | null }[];
}

/** Respuesta de `admin_detalle_taller`. */
export interface AdminDetalleTaller {
  taller: {
    id: string;
    nombre: string;
    rnc: string | null;
    telefono: string | null;
    email: string | null;
    direccion: string | null;
    activo: boolean;
    created_at: string;
  };
  plan: {
    id: string;
    nombre: string;
    precio_mensual: number;
    limites: { sucursales: number; usuarios: number; ordenes_mes: number } | null;
  } | null;
  uso: {
    miembros: number;
    sucursales: number;
    clientes: number;
    ordenes_mes: number;
    ordenes: number;
    facturas: number;
    ultima_orden: string | null;
  };
  miembros: { email: string; nombre: string | null; rol: string; activo: boolean; ultimo_acceso: string | null }[];
  notas: { id: string; nota: string; autor: string | null; created_at: string }[];
  historial: { accion: string; detalle: Record<string, unknown>; admin: string | null; created_at: string }[];
}

export interface AdminAuditoria {
  id: string;
  created_at: string;
  admin_email: string | null;
  accion: string;
  taller_id: string | null;
  taller_nombre: string | null;
  detalle: Record<string, unknown>;
}

export type TipoReporte = 'sugerencia' | 'error' | 'consulta';
export type EstadoReporte = 'nuevo' | 'en_revision' | 'resuelto' | 'descartado';

/** Fila de `admin_listar_reportes`. */
export interface AdminReporte {
  id: string;
  created_at: string;
  updated_at: string | null;
  tipo: TipoReporte;
  asunto: string;
  mensaje: string;
  estado: EstadoReporte;
  respuesta: string | null;
  taller_id: string;
  taller_nombre: string;
  usuario_email: string | null;
  usuario_nombre: string | null;
}

/** Reporte visto por quien lo envió (tabla `reportes`). */
export interface Reporte {
  id: string;
  created_at: string;
  tipo: TipoReporte;
  asunto: string;
  mensaje: string;
  estado: EstadoReporte;
  respuesta: string | null;
}

export interface Anuncio {
  id: string;
  mensaje: string;
  tipo: 'info' | 'aviso';
  activo: boolean;
  hasta: string | null;
  created_at: string;
}

/** Sesión de soporte abierta por el administrador de la plataforma dentro de un taller. */
export interface SoporteActivo {
  taller_id: string;
  taller_nombre: string;
  motivo: string;
  expira: string;
}

export const ETIQUETA_ESTADO_REPORTE: Record<EstadoReporte, string> = {
  nuevo: 'Nuevo',
  en_revision: 'En revisión',
  resuelto: 'Resuelto',
  descartado: 'Descartado',
};

export const ETIQUETA_TIPO_REPORTE: Record<TipoReporte, string> = {
  sugerencia: 'Sugerencia',
  error: 'Error',
  consulta: 'Consulta',
};
