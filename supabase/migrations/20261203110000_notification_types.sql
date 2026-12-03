-- KiloFly native: the old check only allowed info/success/warning/error, so confirm_payment
-- (which sends 'payment_received' / 'payment_confirmed') failed and every payment stayed "pending".
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type ~ '^[a-z_]{1,40}$');

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261203110000', 'notification_types', array[]::text[]) on conflict do nothing;
