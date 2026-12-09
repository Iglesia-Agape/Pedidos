-- Ágape Coffee: forma de pago, pedido en barra y premio desde el menú.
-- Pégalo y ejecútalo en el SQL Editor de Supabase (una sola vez).

-- 1) Columnas nuevas
alter table public.pedidos
  add column if not exists forma_pago text,
  add column if not exists origen text not null default 'app';

alter table public.pedidos drop constraint if exists pedidos_forma_pago_chk;
alter table public.pedidos
  add constraint pedidos_forma_pago_chk
  check (forma_pago is null or forma_pago in ('efectivo', 'transferencia', 'pos'));

alter table public.pedidos drop constraint if exists pedidos_origen_chk;
alter table public.pedidos
  add constraint pedidos_origen_chk
  check (origen in ('app', 'mostrador'));

alter table public.config_fidelidad
  add column if not exists premio_producto_id text;

-- 2) Pago desde el panel
create or replace function public.marcar_pago(p_id bigint, p_pago text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not es_personal() then raise exception 'No autorizado'; end if;
  if p_pago is distinct from null and p_pago not in ('efectivo', 'transferencia', 'pos') then
    raise exception 'Forma de pago no válida';
  end if;
  update pedidos set forma_pago = p_pago where id = p_id;
  if not found then raise exception 'Pedido no encontrado'; end if;
  return jsonb_build_object('ok', true, 'forma_pago', p_pago);
end $function$;

-- 3) Pedido presencial (barra / mostrador)
create or replace function public.crear_pedido_mostrador(
  p_nombre text,
  p_items jsonb,
  p_obs text default ''::text,
  p_pago text default null
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_hoy date := hoy_hn(); v_num int; v_total numeric := 0; v_item jsonb; v_items jsonb := '[]'::jsonb;
  v_prod productos; v_cant int;
begin
  if not es_personal() then raise exception 'No autorizado'; end if;

  p_nombre := left(trim(regexp_replace(coalesce(p_nombre,''), '\s+', ' ', 'g')), 40);
  if length(p_nombre) < 2 then p_nombre := 'Mostrador'; end if;
  if p_pago is not null and p_pago not in ('efectivo', 'transferencia', 'pos') then
    raise exception 'Forma de pago no válida';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 60 then
    raise exception 'AGAPE: Pedido inválido.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := (v_item->>'cant')::int;
    if v_cant is null or v_cant not between 1 and 50 then raise exception 'AGAPE: Pedido inválido.'; end if;
    select * into v_prod from productos where id = v_item->>'id';
    if not found then raise exception 'AGAPE: Un producto ya no está en el menú. Recarga la página.'; end if;
    v_total := v_total + v_cant * v_prod.precio;
    v_items := v_items || jsonb_build_object(
      'id', v_prod.id, 'nombre', v_prod.nombre, 'detalle', coalesce(v_prod.vol, ''),
      'cant', v_cant, 'precio', v_prod.precio);
  end loop;

  insert into contador_orden (fecha, ultimo) values (v_hoy, 1)
  on conflict (fecha) do update set ultimo = contador_orden.ultimo + 1 returning ultimo into v_num;

  insert into pedidos (numero, fecha, cliente_nombre, items, observaciones, total, user_id, forma_pago, origen)
  values (v_num, v_hoy, p_nombre, v_items, left(coalesce(p_obs,''), 200), v_total, null, p_pago, 'mostrador');
  return v_num;
end $function$;

-- 4) Resumen con filtro de pago
drop function if exists public.resumen_periodo(date, date);
drop function if exists public.resumen_periodo(date, date, text);

create function public.resumen_periodo(desde date, hasta date, p_pago text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare r jsonb;
        v_pago text := nullif(btrim(coalesce(p_pago, '')), '');
begin
  if not es_personal() then raise exception 'No autorizado'; end if;
  if v_pago is not null and v_pago not in ('efectivo', 'transferencia', 'pos', 'sin') then
    raise exception 'Forma de pago no válida';
  end if;

  select jsonb_build_object('pedidos', count(*), 'total', coalesce(sum(total), 0))
    into r
    from pedidos
   where fecha between desde and hasta and estado <> 'cancelado'
     and (
       v_pago is null
       or (v_pago = 'sin' and forma_pago is null)
       or forma_pago = v_pago
     );

  r := r || jsonb_build_object('ranking', coalesce((
    select jsonb_agg(jsonb_build_object('nombre', n, 'cantidad', c) order by c desc)
      from (select it->>'nombre' as n, sum((it->>'cant')::int) as c
              from pedidos p, jsonb_array_elements(p.items) it
             where p.fecha between desde and hasta and p.estado <> 'cancelado'
               and (
                 v_pago is null
                 or (v_pago = 'sin' and p.forma_pago is null)
                 or p.forma_pago = v_pago
               )
             group by 1) x
  ), '[]'::jsonb));

  r := r || jsonb_build_object('por_dia', coalesce((
    select jsonb_agg(jsonb_build_object('fecha', d::date, 'total', coalesce(t, 0)) order by d)
      from generate_series(desde, hasta, interval '1 day') d
      left join (select fecha, sum(total) as t from pedidos
                  where fecha between desde and hasta and estado <> 'cancelado'
                    and (
                      v_pago is null
                      or (v_pago = 'sin' and forma_pago is null)
                      or forma_pago = v_pago
                    )
                  group by fecha) q on q.fecha = d::date
  ), '[]'::jsonb));

  -- Desglose siempre completo (sin el filtro), para ver efectivo / transferencia / POS / sin registrar
  r := r || jsonb_build_object('por_pago', coalesce((
    select jsonb_agg(jsonb_build_object('pago', k, 'pedidos', n, 'total', t) order by
           case k when 'efectivo' then 1 when 'transferencia' then 2 when 'pos' then 3 else 4 end)
      from (select coalesce(forma_pago, 'sin') as k, count(*)::int as n, coalesce(sum(total), 0) as t
              from pedidos
             where fecha between desde and hasta and estado <> 'cancelado'
             group by 1) x
  ), '[]'::jsonb));

  return r;
end $function$;

-- 5) Fidelización: el premio es un producto del menú
drop function if exists public.guardar_config(boolean, numeric, integer, text, integer);
drop function if exists public.guardar_config(boolean, numeric, integer, text, integer, text);

create function public.guardar_config(
  p_activo boolean,
  p_monto numeric,
  p_sellos integer,
  p_premio text,
  p_horas integer,
  p_producto_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_nombre text;
begin
  if not es_admin() then raise exception 'Solo el administrador puede cambiar las reglas'; end if;
  p_producto_id := nullif(btrim(coalesce(p_producto_id, '')), '');
  if p_producto_id is not null then
    select nombre into v_nombre from productos where id = p_producto_id;
    if not found then raise exception 'Elige un producto del menú'; end if;
    p_premio := left(trim(v_nombre), 60);
  else
    p_premio := left(trim(coalesce(p_premio, '')), 60);
  end if;
  if length(p_premio) < 2 then raise exception 'Elige el producto del premio'; end if;
  if p_monto < 0 or p_sellos not between 2 and 50 or p_horas not between 1 and 24 then
    raise exception 'Valores fuera de rango'; end if;
  update config_fidelidad set activo = p_activo, monto_minimo = p_monto,
         sellos_requeridos = p_sellos, premio = p_premio,
         horas_para_sellar = p_horas, premio_producto_id = p_producto_id
   where id = 1;
  return obtener_config();
end $function$;

grant execute on function public.marcar_pago(bigint, text) to authenticated;
grant execute on function public.crear_pedido_mostrador(text, jsonb, text, text) to authenticated;
grant execute on function public.resumen_periodo(date, date, text) to authenticated;
grant execute on function public.guardar_config(boolean, numeric, integer, text, integer, text) to authenticated;
