create table if not exists public.bases_credenciais (
  fonte_id text primary key references public.bases_fontes(id) on delete cascade,
  usuario text not null,
  senha_cifrada text,
  ativa boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid,
  ultimo_login_ok_em timestamptz,
  ultimo_erro text,
  bloqueada_por_senha boolean not null default false
);
alter table public.bases_credenciais enable row level security;
revoke all on public.bases_credenciais from anon, authenticated;
grant all on public.bases_credenciais to service_role;