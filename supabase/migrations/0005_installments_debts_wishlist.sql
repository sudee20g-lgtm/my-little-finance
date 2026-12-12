-- Taksitli alışveriş, borç/alacak defteri, dilek listesi ve fiş fotoğrafı

create table if not exists public.installments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  total_amount  bigint not null check (total_amount > 0),
  count         int not null check (count between 2 and 60),
  first_date    date not null,
  category_id   uuid references public.categories(id) on delete set null,
  payment_method text,
  card_id       text,
  spending_type text,
  note          text,
  paid_count    int not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists installments_user_idx on public.installments(user_id);

create table if not exists public.debts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  person      text not null check (char_length(person) between 1 and 60),
  amount      bigint not null check (amount > 0),
  direction   text not null check (direction in ('lent', 'borrowed')),
  date        date not null,
  due_date    date,
  note        text,
  settled_at  date,
  created_at  timestamptz not null default now()
);
create index if not exists debts_user_idx on public.debts(user_id);

create table if not exists public.wishlist (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 100),
  price        bigint check (price is null or price >= 0),
  url          text,
  image_url    text,
  priority     int not null default 2 check (priority between 1 and 3),
  note         text,
  goal_id      uuid references public.savings_goals(id) on delete set null,
  purchased_at date,
  created_at   timestamptz not null default now()
);
create index if not exists wishlist_user_idx on public.wishlist(user_id);

alter table public.transactions add column if not exists installment_id uuid references public.installments(id) on delete set null;
alter table public.transactions add column if not exists installment_no int;
alter table public.transactions add column if not exists receipt_url text;

-- Aynı taksit iki kez kaydedilmesin
create unique index if not exists transactions_installment_uniq
  on public.transactions(installment_id, installment_no)
  where installment_id is not null;

-- Her kullanıcı yalnızca kendi kayıtlarını görür
do $$
declare t text;
begin
  foreach t in array array['installments', 'debts', 'wishlist']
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

-- Başka kullanıcının taksit planına / hedefine bağlanmayı engelle
create or replace function public.check_owner_refs_v2() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'transactions' then
    if new.installment_id is not null and not exists (select 1 from installments where id = new.installment_id and user_id = new.user_id) then
      raise exception 'Geçersiz taksit planı';
    end if;
  elsif tg_table_name = 'installments' then
    if new.category_id is not null and not exists (select 1 from categories where id = new.category_id and user_id = new.user_id) then
      raise exception 'Geçersiz kategori';
    end if;
  elsif tg_table_name = 'wishlist' then
    if new.goal_id is not null and not exists (select 1 from savings_goals where id = new.goal_id and user_id = new.user_id) then
      raise exception 'Geçersiz hedef';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_tx_owner_v2 on public.transactions;
create trigger trg_tx_owner_v2 before insert or update on public.transactions
  for each row execute function public.check_owner_refs_v2();
drop trigger if exists trg_inst_owner on public.installments;
create trigger trg_inst_owner before insert or update on public.installments
  for each row execute function public.check_owner_refs_v2();
drop trigger if exists trg_wish_owner on public.wishlist;
create trigger trg_wish_owner before insert or update on public.wishlist
  for each row execute function public.check_owner_refs_v2();
