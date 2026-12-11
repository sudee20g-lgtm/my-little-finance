-- Kartlarım: kullanıcının kayıtlı kartları ve işlemin hangi kartla ödendiği
alter table public.user_settings add column if not exists cards jsonb;
alter table public.transactions add column if not exists card_id text;
