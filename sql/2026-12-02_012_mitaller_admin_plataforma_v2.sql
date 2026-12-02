-- Mi Taller · 2026-12-02 · 012 · panel de administración v2
-- Auditoría de acciones, soporte (entrar a un taller), métricas, detalle de taller con notas,
-- edición de planes, anuncios y reportes/sugerencias de los usuarios.
-- Aditiva: no cambia firmas existentes. Tablas de plataforma (sin taller_id) solo se tocan por RPC.

-- -------------------------------------------------------------------------------------
-- Tablas
-- -------------------------------------------------------------------------------------
create table if not exists mitaller.admin_auditoria (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null,
  accion      text not null,
  taller_id   uuid references mitaller.talleres(id) on delete set null,
  detalle     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists admin_auditoria_fecha_idx on mitaller.admin_auditoria (created_at desc);
create index if not exists admin_auditoria_taller_idx on mitaller.admin_auditoria (taller_id);
alter table mitaller.admin_auditoria enable row level security;

create table if not exists mitaller.soporte_sesiones (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null,
  taller_id   uuid not null references mitaller.talleres(id) on delete cascade,
  motivo      text not null,
  inicio      timestamptz not null default now(),
  expira      timestamptz not null,
  fin         timestamptz
);
create index if not exists soporte_sesiones_abiertas_idx on mitaller.soporte_sesiones (admin_id, taller_id) where fin is null;
alter table mitaller.soporte_sesiones enable row level security;

create table if not exists mitaller.admin_notas (
  id          uuid primary key default gen_random_uuid(),
  taller_id   uuid not null references mitaller.talleres(id) on delete cascade,
  autor       uuid not null,
  nota        text not null check (char_length(nota) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists admin_notas_taller_idx on mitaller.admin_notas (taller_id, created_at desc);
alter table mitaller.admin_notas enable row level security;

create table if not exists mitaller.anuncios (
  id          uuid primary key default gen_random_uuid(),
  mensaje     text not null check (char_length(mensaje) between 1 and 300),
  tipo        text not null default 'info' check (tipo in ('info', 'aviso')),
  activo      boolean not null default true,
  hasta       timestamptz,
  created_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);
alter table mitaller.anuncios enable row level security;
drop policy if exists anuncios_select on mitaller.anuncios;
create policy anuncios_select on mitaller.anuncios for select to authenticated
  using (activo and (hasta is null or hasta > now()));

create table if not exists mitaller.reportes (
  id            uuid primary key default gen_random_uuid(),
  taller_id     uuid not null references mitaller.talleres(id) on delete cascade,
  user_id       uuid not null,
  tipo          text not null check (tipo in ('sugerencia', 'error', 'consulta')),
  asunto        text not null check (char_length(asunto) between 3 and 120),
  mensaje       text not null check (char_length(mensaje) between 5 and 2000),
  estado        text not null default 'nuevo' check (estado in ('nuevo', 'en_revision', 'resuelto', 'descartado')),
  respuesta     text check (respuesta is null or char_length(respuesta) <= 1000),
  atendido_por  uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz
);
create index if not exists reportes_estado_idx on mitaller.reportes (estado, created_at desc);
create index if not exists reportes_taller_idx on mitaller.reportes (taller_id);
create index if not exists reportes_user_idx on mitaller.reportes (user_id, created_at desc);
alter table mitaller.reportes enable row level security;
drop policy if exists reportes_select on mitaller.reportes;
create policy reportes_select on mitaller.reportes for select to authenticated
  using (user_id = (select auth.uid()) and mitaller.es_miembro(taller_id));

drop trigger if exists anuncios_set_updated_at on mitaller.anuncios;
create trigger anuncios_set_updated_at before update on mitaller.anuncios
  for each row execute function mitaller.set_updated_at();
drop trigger if exists reportes_set_updated_at on mitaller.reportes;
create trigger reportes_set_updated_at before update on mitaller.reportes
  for each row execute function mitaller.set_updated_at();

-- -------------------------------------------------------------------------------------
-- Auditoría (solo la llaman otras funciones security definer)
-- -------------------------------------------------------------------------------------
create or replace function mitaller._auditar(p_accion text, p_taller uuid, p_detalle jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = mitaller, public as $$
  insert into mitaller.admin_auditoria (admin_id, accion, taller_id, detalle)
  values (auth.uid(), p_accion, p_taller, coalesce(p_detalle, '{}'::jsonb));
$$;

-- -------------------------------------------------------------------------------------
-- Soporte: el administrador de la plataforma actúa como propietario del taller durante una sesión
-- registrada (motivo obligatorio, vence en 2 horas). El RLS lo trata como miembro propietario.
-- -------------------------------------------------------------------------------------
create or replace function mitaller.soporte_activa(p_taller uuid) returns boolean
language sql stable security definer set search_path = mitaller, public as $$
  select mitaller.es_admin_plataforma() and exists (
    select 1 from mitaller.soporte_sesiones s
    where s.admin_id = auth.uid() and s.taller_id = p_taller and s.fin is null and s.expira > now()
  );
$$;

create or replace function mitaller.es_miembro(p_taller uuid) returns boolean
language sql stable security definer set search_path = mitaller, public as $$
  select exists (
    select 1
    from mitaller.miembros m
    join mitaller.talleres t on t.id = m.taller_id
    where m.taller_id = p_taller and m.user_id = auth.uid() and m.activo and t.activo
  ) or mitaller.soporte_activa(p_taller);
$$;

create or replace function mitaller.rol_en_taller(p_taller uuid) returns mitaller.rol_miembro
language sql stable security definer set search_path = mitaller, public as $$
  select coalesce(
    (select m.rol
       from mitaller.miembros m
       join mitaller.talleres t on t.id = m.taller_id
      where m.taller_id = p_taller and m.user_id = auth.uid() and m.activo and t.activo
      limit 1),
    case when mitaller.soporte_activa(p_taller) then 'propietario'::mitaller.rol_miembro end
  );
$$;

create or replace function mitaller.mis_talleres() returns setof mitaller.talleres
language sql stable security definer set search_path = mitaller, public as $$
  select t.* from mitaller.talleres t
  where exists (select 1 from mitaller.miembros m where m.taller_id = t.id and m.user_id = auth.uid() and m.activo)
     or mitaller.soporte_activa(t.id)
  order by t.created_at;
$$;

create or replace function mitaller.soporte_activo() returns jsonb
language sql stable security definer set search_path = mitaller, public as $$
  select jsonb_build_object('taller_id', s.taller_id, 'taller_nombre', t.nombre, 'motivo', s.motivo, 'expira', s.expira)
  from mitaller.soporte_sesiones s
  join mitaller.talleres t on t.id = s.taller_id
  where mitaller.es_admin_plataforma() and s.admin_id = auth.uid() and s.fin is null and s.expira > now()
  order by s.inicio desc
  limit 1;
$$;

create or replace function mitaller.admin_iniciar_soporte(p_taller uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = mitaller, public as $$
begin
  perform mitaller.exigir_admin_plataforma();
  if char_length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Escribe el motivo del acceso (mínimo 5 caracteres)';
  end if;
  if not exists (select 1 from mitaller.talleres where id = p_taller) then
    raise exception 'El taller no existe';
  end if;
  update mitaller.soporte_sesiones set fin = now() where admin_id = auth.uid() and fin is null;
  insert into mitaller.soporte_sesiones (admin_id, taller_id, motivo, expira)
  values (auth.uid(), p_taller, trim(p_motivo), now() + interval '2 hours');
  perform mitaller._auditar('soporte_inicio', p_taller, jsonb_build_object('motivo', trim(p_motivo)));
  return mitaller.soporte_activo();
end;
$$;

create or replace function mitaller.admin_terminar_soporte() returns void
language plpgsql security definer set search_path = mitaller, public as $$
declare
  v_taller uuid;
begin
  perform mitaller.exigir_admin_plataforma();
  for v_taller in
    update mitaller.soporte_sesiones set fin = now()
     where admin_id = auth.uid() and fin is null
    returning taller_id
  loop
    perform mitaller._auditar('soporte_fin', v_taller, '{}'::jsonb);
  end loop;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Acciones existentes, ahora auditadas (misma firma)
-- -------------------------------------------------------------------------------------
create or replace function mitaller.admin_cambiar_plan(p_taller uuid, p_plan text) returns void
language plpgsql security definer set search_path = mitaller, public as $$
declare
  v_anterior text;
begin
  perform mitaller.exigir_admin_plataforma();
  if not exists (select 1 from mitaller.planes where id = p_plan and activo) then
    raise exception 'El plan no existe o no está disponible';
  end if;
  if not exists (select 1 from mitaller.talleres where id = p_taller) then
    raise exception 'El taller no existe';
  end if;
  select plan_id into v_anterior from mitaller.suscripciones where taller_id = p_taller and estado = 'activa';
  if v_anterior = p_plan then
    return;
  end if;
  update mitaller.suscripciones set estado = 'cancelada', fin = current_date
   where taller_id = p_taller and estado = 'activa';
  insert into mitaller.suscripciones (taller_id, plan_id) values (p_taller, p_plan);
  perform mitaller._auditar('plan_cambiado', p_taller, jsonb_build_object('de', v_anterior, 'a', p_plan));
end;
$$;

create or replace function mitaller.admin_activar_taller(p_taller uuid, p_activo boolean) returns void
language plpgsql security definer set search_path = mitaller, public as $$
begin
  perform mitaller.exigir_admin_plataforma();
  update mitaller.talleres set activo = coalesce(p_activo, true) where id = p_taller;
  if not found then
    raise exception 'El taller no existe';
  end if;
  perform mitaller._auditar(case when coalesce(p_activo, true) then 'taller_reactivado' else 'taller_suspendido' end, p_taller, '{}'::jsonb);
end;
$$;

-- -------------------------------------------------------------------------------------
-- Métricas
-- -------------------------------------------------------------------------------------
create or replace function mitaller.admin_metricas() returns jsonb
language plpgsql stable security definer set search_path = mitaller, public as $$
begin
  perform mitaller.exigir_admin_plataforma();
  return jsonb_build_object(
    'mrr', (select coalesce(sum(p.precio_mensual), 0)
              from mitaller.suscripciones s
              join mitaller.planes p on p.id = s.plan_id
              join mitaller.talleres t on t.id = s.taller_id
             where s.estado = 'activa' and t.activo),
    'talleres_nuevos_30d', (select count(*) from mitaller.talleres where created_at >= now() - interval '30 days'),
    'talleres_con_actividad_30d', (select count(distinct taller_id) from mitaller.ordenes_trabajo where created_at >= now() - interval '30 days'),
    'reportes_nuevos', (select count(*) from mitaller.reportes where estado = 'nuevo'),
    'serie', (select coalesce(jsonb_agg(jsonb_build_object(
                'mes', to_char(m, 'YYYY-MM'),
                'talleres_nuevos', (select count(*) from mitaller.talleres x where date_trunc('month', x.created_at) = m),
                'ordenes', (select count(*) from mitaller.ordenes_trabajo o where date_trunc('month', o.created_at) = m)
              ) order by m), '[]'::jsonb)
              from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m),
    'en_riesgo', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'ultima_orden', u.ultima) order by t.nombre), '[]'::jsonb)
                    from mitaller.talleres t
                    left join lateral (select max(o.created_at) as ultima from mitaller.ordenes_trabajo o where o.taller_id = t.id) u on true
                   where t.activo and t.created_at < now() - interval '14 days'
                     and (u.ultima is null or u.ultima < now() - interval '14 days'))
  );
end;
$$;

-- -------------------------------------------------------------------------------------
-- Detalle de un taller + notas internas
-- -------------------------------------------------------------------------------------
create or replace function mitaller.admin_detalle_taller(p_taller uuid) returns jsonb
language plpgsql stable security definer set search_path = mitaller, public as $$
declare
  v jsonb;
begin
  perform mitaller.exigir_admin_plataforma();
  if not exists (select 1 from mitaller.talleres where id = p_taller) then
    raise exception 'El taller no existe';
  end if;
  select jsonb_build_object(
    'taller', (select jsonb_build_object('id', t.id, 'nombre', t.nombre, 'rnc', t.rnc, 'telefono', t.telefono,
                       'email', t.email, 'direccion', t.direccion, 'activo', t.activo, 'created_at', t.created_at)
                 from mitaller.talleres t where t.id = p_taller),
    'plan', (select jsonb_build_object('id', p.id, 'nombre', p.nombre, 'precio_mensual', p.precio_mensual, 'limites', p.limites)
               from mitaller.suscripciones s join mitaller.planes p on p.id = s.plan_id
              where s.taller_id = p_taller and s.estado = 'activa'),
    'uso', jsonb_build_object(
      'miembros', (select count(*) from mitaller.miembros where taller_id = p_taller and activo),
      'sucursales', (select count(*) from mitaller.sucursales where taller_id = p_taller and activa),
      'clientes', (select count(*) from mitaller.clientes where taller_id = p_taller),
      'ordenes_mes', (select count(*) from mitaller.ordenes_trabajo where taller_id = p_taller and created_at >= date_trunc('month', now())),
      'ordenes', (select count(*) from mitaller.ordenes_trabajo where taller_id = p_taller),
      'facturas', (select count(*) from mitaller.facturas where taller_id = p_taller),
      'ultima_orden', (select max(created_at) from mitaller.ordenes_trabajo where taller_id = p_taller)),
    'miembros', (select coalesce(jsonb_agg(jsonb_build_object('email', u.email, 'nombre', coalesce(pf.nombre, u.raw_user_meta_data ->> 'nombre'),
                       'rol', m.rol, 'activo', m.activo, 'ultimo_acceso', u.last_sign_in_at) order by m.created_at), '[]'::jsonb)
                   from mitaller.miembros m
                   join auth.users u on u.id = m.user_id
                   left join mitaller.perfiles pf on pf.user_id = m.user_id
                  where m.taller_id = p_taller),
    'notas', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'nota', n.nota, 'autor', u.email, 'created_at', n.created_at) order by n.created_at desc), '[]'::jsonb)
                from (select * from mitaller.admin_notas where taller_id = p_taller order by created_at desc limit 50) n
                left join auth.users u on u.id = n.autor),
    'historial', (select coalesce(jsonb_agg(jsonb_build_object('accion', a.accion, 'detalle', a.detalle, 'admin', u.email, 'created_at', a.created_at) order by a.created_at desc), '[]'::jsonb)
                    from (select * from mitaller.admin_auditoria where taller_id = p_taller order by created_at desc limit 20) a
                    left join auth.users u on u.id = a.admin_id)
  ) into v;
  return v;
end;
$$;

create or replace function mitaller.admin_agregar_nota(p_taller uuid, p_nota text) returns void
language plpgsql security definer set search_path = mitaller, public as $$
begin
  perform mitaller.exigir_admin_plataforma();
  if char_length(trim(coalesce(p_nota, ''))) = 0 then
    raise exception 'La nota no puede estar vacía';
  end if;
  if not exists (select 1 from mitaller.talleres where id = p_taller) then
    raise exception 'El taller no existe';
  end if;
  insert into mitaller.admin_notas (taller_id, autor, nota) values (p_taller, auth.uid(), left(trim(p_nota), 1000));
  perform mitaller._auditar('nota_agregada', p_taller, '{}'::jsonb);
end;
$$;

-- -------------------------------------------------------------------------------------
-- Auditoría (lectura)
-- -------------------------------------------------------------------------------------
create or replace function mitaller.admin_auditoria_listar(p_limite int default 100, p_accion text default null)
returns table (id uuid, created_at timestamptz, admin_email text, accion text, taller_id uuid, taller_nombre text, detalle jsonb)
language plpgsql stable security definer set search_path = mitaller, public as $$
#variable_conflict use_column
begin
  perform mitaller.exigir_admin_plataforma();
  return query
  select a.id, a.created_at, u.email::text, a.accion, a.taller_id, t.nombre, a.detalle
    from mitaller.admin_auditoria a
    left join auth.users u on u.id = a.admin_id
    left join mitaller.talleres t on t.id = a.taller_id
   where p_accion is null or a.accion = p_accion
   order by a.created_at desc
   limit least(greatest(coalesce(p_limite, 100), 1), 500);
end;
$$;

-- -------------------------------------------------------------------------------------
-- Planes
-- -------------------------------------------------------------------------------------
create or replace function mitaller.admin_editar_plan(
  p_plan text, p_nombre text, p_precio numeric, p_limites jsonb, p_activo boolean
) returns void
language plpgsql security definer set search_path = mitaller, public as $$
declare
  v_antes mitaller.planes;
  v_clave text;
begin
  perform mitaller.exigir_admin_plataforma();
  select * into v_antes from mitaller.planes where id = p_plan for update;
  if not found then
    raise exception 'El plan no existe';
  end if;
  if char_length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'El plan necesita un nombre';
  end if;
  if p_precio is null or p_precio < 0 or p_precio > 1000000 then
    raise exception 'El precio mensual no es válido';
  end if;
  if p_limites is not null then
    if jsonb_typeof(p_limites) <> 'object' then
      raise exception 'Los límites no son válidos';
    end if;
    foreach v_clave in array array['sucursales', 'usuarios', 'ordenes_mes'] loop
      if jsonb_typeof(p_limites -> v_clave) <> 'number' or (p_limites ->> v_clave)::numeric < 1 then
        raise exception 'El límite "%" debe ser un número mayor o igual a 1', v_clave;
      end if;
    end loop;
  end if;
  if not coalesce(p_activo, true) and exists (
       select 1 from mitaller.suscripciones where plan_id = p_plan and estado = 'activa') then
    raise exception 'No se puede desactivar un plan con suscripciones activas';
  end if;
  update mitaller.planes
     set nombre = trim(p_nombre), precio_mensual = round(p_precio, 2), limites = p_limites, activo = coalesce(p_activo, true)
   where id = p_plan;
  perform mitaller._auditar('plan_editado', null, jsonb_build_object(
    'plan', p_plan,
    'antes', jsonb_build_object('nombre', v_antes.nombre, 'precio_mensual', v_antes.precio_mensual, 'limites', v_antes.limites, 'activo', v_antes.activo),
    'despues', jsonb_build_object('nombre', trim(p_nombre), 'precio_mensual', round(p_precio, 2), 'limites', p_limites, 'activo', coalesce(p_activo, true))));
end;
$$;

-- -------------------------------------------------------------------------------------
-- Anuncios
-- -------------------------------------------------------------------------------------
create or replace function mitaller.admin_listar_anuncios() returns setof mitaller.anuncios
language plpgsql stable security definer set search_path = mitaller, public as $$
begin
  perform mitaller.exigir_admin_plataforma();
  return query select * from mitaller.anuncios order by created_at desc limit 100;
end;
$$;

create or replace function mitaller.admin_guardar_anuncio(
  p_id uuid, p_mensaje text, p_tipo text, p_activo boolean, p_hasta timestamptz
) returns uuid
language plpgsql security definer set search_path = mitaller, public as $$
declare
  v_id uuid;
begin
  perform mitaller.exigir_admin_plataforma();
  if char_length(trim(coalesce(p_mensaje, ''))) = 0 or char_length(p_mensaje) > 300 then
    raise exception 'El mensaje debe tener entre 1 y 300 caracteres';
  end if;
  if p_tipo not in ('info', 'aviso') then
    raise exception 'Tipo de anuncio no válido';
  end if;
  if p_id is null then
    insert into mitaller.anuncios (mensaje, tipo, activo, hasta, created_by)
    values (trim(p_mensaje), p_tipo, coalesce(p_activo, true), p_hasta, auth.uid())
    returning id into v_id;
    perform mitaller._auditar('anuncio_creado', null, jsonb_build_object('id', v_id, 'mensaje', trim(p_mensaje)));
  else
    update mitaller.anuncios
       set mensaje = trim(p_mensaje), tipo = p_tipo, activo = coalesce(p_activo, true), hasta = p_hasta
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'El anuncio no existe';
    end if;
    perform mitaller._auditar('anuncio_editado', null, jsonb_build_object('id', v_id, 'activo', coalesce(p_activo, true)));
  end if;
  return v_id;
end;
$$;

-- -------------------------------------------------------------------------------------
-- Reportes y sugerencias
-- -------------------------------------------------------------------------------------
create or replace function mitaller.enviar_reporte(p_taller uuid, p_tipo text, p_asunto text, p_mensaje text) returns uuid
language plpgsql security definer set search_path = mitaller, public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not exists (
       select 1 from mitaller.miembros m
       join mitaller.talleres t on t.id = m.taller_id
       where m.taller_id = p_taller and m.user_id = auth.uid() and m.activo and t.activo) then
    raise exception 'No perteneces a este taller';
  end if;
  if p_tipo not in ('sugerencia', 'error', 'consulta') then
    raise exception 'Tipo de reporte no válido';
  end if;
  if char_length(trim(coalesce(p_asunto, ''))) not between 3 and 120 then
    raise exception 'El asunto debe tener entre 3 y 120 caracteres';
  end if;
  if char_length(trim(coalesce(p_mensaje, ''))) not between 5 and 2000 then
    raise exception 'El mensaje debe tener entre 5 y 2000 caracteres';
  end if;
  if (select count(*) from mitaller.reportes where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Enviaste muchos reportes hoy. Intenta de nuevo mañana.';
  end if;
  insert into mitaller.reportes (taller_id, user_id, tipo, asunto, mensaje)
  values (p_taller, auth.uid(), p_tipo, trim(p_asunto), trim(p_mensaje))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function mitaller.admin_listar_reportes(p_estado text default null)
returns table (
  id uuid, created_at timestamptz, updated_at timestamptz, tipo text, asunto text, mensaje text, estado text,
  respuesta text, taller_id uuid, taller_nombre text, usuario_email text, usuario_nombre text
)
language plpgsql stable security definer set search_path = mitaller, public as $$
#variable_conflict use_column
begin
  perform mitaller.exigir_admin_plataforma();
  return query
  select r.id, r.created_at, r.updated_at, r.tipo, r.asunto, r.mensaje, r.estado, r.respuesta, r.taller_id, t.nombre,
         u.email::text, coalesce(pf.nombre, u.raw_user_meta_data ->> 'nombre')
    from mitaller.reportes r
    join mitaller.talleres t on t.id = r.taller_id
    left join auth.users u on u.id = r.user_id
    left join mitaller.perfiles pf on pf.user_id = r.user_id
   where p_estado is null or r.estado = p_estado
   order by (r.estado = 'nuevo') desc, r.created_at desc
   limit 300;
end;
$$;

create or replace function mitaller.admin_actualizar_reporte(p_id uuid, p_estado text, p_respuesta text) returns void
language plpgsql security definer set search_path = mitaller, public as $$
declare
  v_taller uuid;
begin
  perform mitaller.exigir_admin_plataforma();
  if p_estado not in ('nuevo', 'en_revision', 'resuelto', 'descartado') then
    raise exception 'Estado no válido';
  end if;
  if char_length(coalesce(p_respuesta, '')) > 1000 then
    raise exception 'La respuesta es demasiado larga (máximo 1000 caracteres)';
  end if;
  update mitaller.reportes
     set estado = p_estado, respuesta = nullif(trim(coalesce(p_respuesta, '')), ''), atendido_por = auth.uid()
   where id = p_id
  returning taller_id into v_taller;
  if v_taller is null then
    raise exception 'El reporte no existe';
  end if;
  perform mitaller._auditar('reporte_actualizado', v_taller, jsonb_build_object('reporte', p_id, 'estado', p_estado));
end;
$$;

-- -------------------------------------------------------------------------------------
-- Permisos: solo las funciones nuevas (no se repite el grant general). _auditar nunca se expone.
-- -------------------------------------------------------------------------------------
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'mitaller'
       and p.proname in ('soporte_activa', 'soporte_activo', 'admin_iniciar_soporte', 'admin_terminar_soporte',
                         'admin_cambiar_plan', 'admin_activar_taller', 'admin_metricas', 'admin_detalle_taller',
                         'admin_agregar_nota', 'admin_auditoria_listar', 'admin_editar_plan', 'admin_listar_anuncios',
                         'admin_guardar_anuncio', 'enviar_reporte', 'admin_listar_reportes', 'admin_actualizar_reporte',
                         'es_miembro', 'rol_en_taller', 'mis_talleres')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  execute 'revoke execute on function mitaller._auditar(text, uuid, jsonb) from public, anon, authenticated';
end;
$$;
