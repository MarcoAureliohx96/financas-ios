-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run.
-- ANTES de rodar, troque SEU_EMAIL@exemplo.com pelo(s) e-mail(s) que podem usar o site.

-- 1) Lista de e-mails autorizados (ninguém lê/escreve essa tabela pela API)
create table if not exists public.allowed_emails (email text primary key);
alter table public.allowed_emails enable row level security;   -- sem policies = bloqueada para a API
insert into public.allowed_emails (email) values (lower('SEU_EMAIL@exemplo.com')) on conflict do nothing;

create or replace function public.is_allowed() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.allowed_emails
                 where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

-- 2) Dados do app: uma linha por usuário (JSON) + número de revisão
create table if not exists public.finance_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb       not null default '{}'::jsonb,
  rev        integer     not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.finance_data enable row level security;

drop policy if exists fd_select on public.finance_data;
drop policy if exists fd_insert on public.finance_data;
drop policy if exists fd_update on public.finance_data;
drop policy if exists fd_delete on public.finance_data;
create policy fd_select on public.finance_data for select to authenticated
  using ((select auth.uid()) = user_id and public.is_allowed());
create policy fd_insert on public.finance_data for insert to authenticated
  with check ((select auth.uid()) = user_id and public.is_allowed());
create policy fd_update on public.finance_data for update to authenticated
  using ((select auth.uid()) = user_id and public.is_allowed())
  with check ((select auth.uid()) = user_id and public.is_allowed());
create policy fd_delete on public.finance_data for delete to authenticated
  using ((select auth.uid()) = user_id and public.is_allowed());

-- 3) Privilegios de tabela. O RLS filtra as linhas, mas o Postgres ainda exige
-- o GRANT: sem isto a API responde 42501 "permission denied for table".
-- Nada e concedido a anon: sem login, nenhum acesso.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.finance_data to authenticated;
