-- KiloFly native: reservation notifications open the reservation when tapped.
-- Two old triggers sent their notification without the reservation id (nothing happened on tap).

create or replace function public.notify_seller_new_reservation()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare buyer_name text; listing_route text;
begin
  select full_name into buyer_name from profiles where id = new.buyer_id;
  select departure || ' → ' || arrival into listing_route from listings where id = new.listing_id;
  perform send_notification(new.seller_id, 'Nouvelle demande de réservation',
    coalesce(buyer_name, 'Un utilisateur') || ' souhaite réserver ' || new.requested_kg || ' kg sur votre trajet ' || listing_route,
    'info', null, new.id, null);
  return new;
end;
$function$;

create or replace function public.notify_buyer_tracking_update()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare buyer_id_val uuid; seller_name text; listing_route text; status_label text; notification_icon text;
begin
  select r.buyer_id into buyer_id_val from reservations r where r.id = new.reservation_id;
  select p.full_name, l.departure || ' → ' || l.arrival into seller_name, listing_route
  from reservations r join profiles p on p.id = r.seller_id join listings l on l.id = r.listing_id
  where r.id = new.reservation_id;
  case new.status
    when 'pending' then status_label := 'En attente de confirmation'; notification_icon := 'info';
    when 'approved' then status_label := 'Réservation confirmée'; notification_icon := 'success';
    when 'rejected' then status_label := 'Réservation refusée'; notification_icon := 'warning';
    when 'picked_up' then status_label := 'Colis récupéré'; notification_icon := 'info';
    when 'at_departure' then status_label := 'À l''aéroport de départ'; notification_icon := 'info';
    when 'in_flight' then status_label := 'En vol'; notification_icon := 'info';
    when 'landed' then status_label := 'Arrivé à destination'; notification_icon := 'info';
    when 'customs' then status_label := 'En douane'; notification_icon := 'info';
    when 'out_for_delivery' then status_label := 'En cours de livraison'; notification_icon := 'info';
    when 'delivered' then status_label := 'Livré !'; notification_icon := 'success';
    when 'in_progress' then status_label := 'En transit'; notification_icon := 'info';
    else status_label := new.status; notification_icon := 'info';
  end case;
  perform send_notification(buyer_id_val, '📦 ' || status_label,
    coalesce(new.description, 'Votre colis sur le trajet ' || listing_route || ' a été mis à jour par ' || seller_name),
    notification_icon, null, new.reservation_id, null);
  return new;
end;
$function$;

-- Repair existing notifications: link them to their reservation when it can be found.
update public.notifications n set reservation_id = r.id
from public.reservations r join public.profiles b on b.id = r.buyer_id join public.listings l on l.id = r.listing_id
where n.reservation_id is null and n.title = 'Nouvelle demande de réservation' and n.user_id = r.seller_id
  and n.message = coalesce(b.full_name, 'Un utilisateur') || ' souhaite réserver ' || r.requested_kg || ' kg sur votre trajet ' || l.departure || ' → ' || l.arrival;

update public.notifications n set reservation_id = t.reservation_id
from public.tracking_events t join public.reservations r on r.id = t.reservation_id
where n.reservation_id is null and n.title like '📦 %' and n.user_id = r.buyer_id
  and abs(extract(epoch from n.created_at - t.created_at)) < 5;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261203100000', 'notification_links', array[]::text[]) on conflict do nothing;
