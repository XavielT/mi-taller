-- Mi Taller · 2026-12-02 · 011 · administradores de la plataforma (cuentas personales)
-- Las cuentas ya existen en auth.users (cuenta compartida de x-core): solo se les otorga el permiso.
-- Incluye de nuevo a xavieldev@gmail.com porque la migración 006 no falla si el correo no coincidía (insert ... select).
insert into mitaller.admins_plataforma (user_id, nota)
select id, 'Propietario de la plataforma'
from auth.users
where lower(email) in ('xavieldev@gmail.com', 'xavieljoseterrerocuevas10@gmail.com')
on conflict (user_id) do nothing;
