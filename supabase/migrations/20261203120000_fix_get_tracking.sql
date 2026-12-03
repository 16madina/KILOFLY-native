-- KiloFly native: get_tracking always failed ("column reference id is ambiguous": the output column
-- is also called id), so the tracking timeline was empty and the traveler was stuck on the first step.
create or replace function public.get_tracking(p_reservation_id uuid)
returns table (
  id uuid, status text, description text, location_name text, is_automatic boolean,
  photo_path text, recipient_name text, has_signature boolean, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.reservations r
                 where r.id = p_reservation_id and (r.buyer_id = auth.uid() or r.seller_id = auth.uid()))
     and not public.has_role(auth.uid(), 'admin') then
    raise exception 'not allowed';
  end if;
  return query
  select e.id, e.status, e.description, e.location_name, coalesce(e.is_automatic, false),
         e.photo_path, e.recipient_name, e.signature_svg is not null, e.created_at
  from public.tracking_events e
  where e.reservation_id = p_reservation_id
  order by e.created_at;
end $$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261203120000', 'fix_get_tracking', array[]::text[]) on conflict do nothing;
