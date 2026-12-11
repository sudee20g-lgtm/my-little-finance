-- Abonelik ödemelerini otomatik kaydetmek için imleç ve kart
alter table public.subscriptions add column if not exists paid_until date;
alter table public.subscriptions add column if not exists card_id text;
