-- Abonelik zamları
alter table public.subscriptions add column if not exists price_changes jsonb;
