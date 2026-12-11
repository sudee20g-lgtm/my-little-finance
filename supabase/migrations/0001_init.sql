-- My Little Finance — veritabanı şeması
-- Tüm tutarlar kuruş cinsinden BIGINT olarak saklanır (ör. 1.250,50 ₺ = 125050).
-- Her tablo user_id ile auth.users'a bağlıdır ve Row Level Security ile korunur.

create extension if not exists "pgcrypto";

-- ───────────────────────────── Kullanıcı ayarları ─────────────────────────────
create table if not exists public.user_settings (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  display_name     text not null default '',
  avatar_url       text,
  currency         text not null default 'TRY' check (currency in ('TRY','USD','EUR','GBP')),
  theme            text not null default 'light' check (theme in ('light','dark')),
  month_start_day  smallint not null default 1 check (month_start_day between 1 and 28),
  notifications    jsonb not null default '{"budget":true,"subscriptions":true,"goals":true,"monthlySummary":true}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ───────────────────────────── Kategoriler ─────────────────────────────
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('income','expense')),
  name        text not null check (char_length(name) between 1 and 60),
  icon        text not null default 'Sparkles',
  color       text not null default '#800F35',
  is_default  boolean not null default false,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (user_id, kind, name)
);
create index if not exists categories_user_idx on public.categories(user_id);

-- ───────────────────────────── İşlemler ─────────────────────────────
create table if not exists public.transactions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users(id) on delete cascade,
  type                   text not null check (type in ('income','expense')),
  title                  text not null check (char_length(title) between 1 and 120),
  amount                 bigint not null check (amount > 0),          -- kuruş
  category_id            uuid references public.categories(id) on delete set null,
  date                   date not null,
  payment_method         text check (payment_method in ('cash','credit_card','debit_card','transfer','other')),
  spending_type          text check (spending_type in ('essential','discretionary','savings')),
  description            text,
  note                   text,                                         -- kişisel günlük notu
  is_recurring           boolean not null default false,
  recurring_last_month   text,                                         -- 'YYYY-MM' — en son üretilen ay
  recurrence_source_id   uuid references public.transactions(id) on delete set null,
  occurrence_month       text,                                         -- 'YYYY-MM'
  subscription_id        uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists transactions_user_date_idx on public.transactions(user_id, date desc);
-- Tekrarlayan işlemlerin aynı ay için iki kez oluşturulmasını engeller
create unique index if not exists transactions_recurrence_uniq
  on public.transactions(recurrence_source_id, occurrence_month)
  where recurrence_source_id is not null;

-- ───────────────────────────── Aylık bütçeler ─────────────────────────────
create table if not exists public.monthly_budgets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  month            text not null check (month ~ '^\d{4}-\d{2}$'),   -- 'YYYY-MM'
  income_plan      bigint not null default 0 check (income_plan >= 0),
  planned_expense  bigint not null default 0 check (planned_expense >= 0),
  savings_target   bigint not null default 0 check (savings_target >= 0),
  category_limits  jsonb not null default '{}'::jsonb,               -- { category_id: kuruş }
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, month)
);

-- ───────────────────────────── Birikim hedefleri ─────────────────────────────
create table if not exists public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  target_amount bigint not null check (target_amount > 0),
  target_date   date,
  description   text,
  image_url     text,
  color         text not null default '#800F35',
  completed_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists savings_goals_user_idx on public.savings_goals(user_id);

create table if not exists public.savings_contributions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  goal_id         uuid not null references public.savings_goals(id) on delete cascade,
  amount          bigint not null check (amount <> 0),                -- + ekleme / − çekme (kuruş)
  date            date not null,
  note            text,
  transaction_id  uuid unique references public.transactions(id) on delete cascade,
  created_at      timestamptz not null default now()
);
create index if not exists savings_contrib_user_idx on public.savings_contributions(user_id, goal_id);

-- ───────────────────────────── Abonelikler ─────────────────────────────
create table if not exists public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 80),
  amount             bigint not null check (amount > 0),
  frequency          text not null default 'monthly' check (frequency in ('weekly','monthly','quarterly','yearly')),
  start_date         date not null,
  next_payment_date  date not null,
  active             boolean not null default true,
  category_id        uuid references public.categories(id) on delete set null,
  payment_method     text,
  color              text not null default '#800F35',
  created_at         timestamptz not null default now()
);

alter table public.transactions
  drop constraint if exists transactions_subscription_fk;
alter table public.transactions
  add constraint transactions_subscription_fk
  foreign key (subscription_id) references public.subscriptions(id) on delete set null;
-- Aynı aboneliğin aynı tarih için iki kez "ödendi" işaretlenmesini engeller
create unique index if not exists transactions_subscription_uniq
  on public.transactions(subscription_id, date)
  where subscription_id is not null;

-- ───────────────────────────── updated_at tetikleyicisi ─────────────────────────────
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_tx_touch on public.transactions;
create trigger trg_tx_touch before update on public.transactions
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_budget_touch on public.monthly_budgets;
create trigger trg_budget_touch before update on public.monthly_budgets
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_settings_touch on public.user_settings;
create trigger trg_settings_touch before update on public.user_settings
  for each row execute function public.touch_updated_at();

-- ───────────────────────────── Row Level Security ─────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['user_settings','categories','transactions','monthly_budgets',
                           'savings_goals','savings_contributions','subscriptions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own_select" on public.%I', t);
    execute format('drop policy if exists "own_insert" on public.%I', t);
    execute format('drop policy if exists "own_update" on public.%I', t);
    execute format('drop policy if exists "own_delete" on public.%I', t);
    execute format('create policy "own_select" on public.%I for select using (auth.uid() = user_id)', t);
    execute format('create policy "own_insert" on public.%I for insert with check (auth.uid() = user_id)', t);
    execute format('create policy "own_update" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "own_delete" on public.%I for delete using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Başka kullanıcının kategorisine / hedefine referans verilmesini engelle
create or replace function public.check_owner_refs() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'transactions' then
    if new.category_id is not null and not exists (select 1 from categories where id = new.category_id and user_id = new.user_id) then
      raise exception 'Geçersiz kategori';
    end if;
    if new.subscription_id is not null and not exists (select 1 from subscriptions where id = new.subscription_id and user_id = new.user_id) then
      raise exception 'Geçersiz abonelik';
    end if;
  elsif tg_table_name = 'savings_contributions' then
    if not exists (select 1 from savings_goals where id = new.goal_id and user_id = new.user_id) then
      raise exception 'Geçersiz hedef';
    end if;
  elsif tg_table_name = 'subscriptions' then
    if new.category_id is not null and not exists (select 1 from categories where id = new.category_id and user_id = new.user_id) then
      raise exception 'Geçersiz kategori';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_tx_owner on public.transactions;
create trigger trg_tx_owner before insert or update on public.transactions
  for each row execute function public.check_owner_refs();
drop trigger if exists trg_contrib_owner on public.savings_contributions;
create trigger trg_contrib_owner before insert or update on public.savings_contributions
  for each row execute function public.check_owner_refs();
drop trigger if exists trg_sub_owner on public.subscriptions;
create trigger trg_sub_owner before insert or update on public.subscriptions
  for each row execute function public.check_owner_refs();
