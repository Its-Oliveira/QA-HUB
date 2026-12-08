# Prompt para o Lovable: credenciais das bases com login, CDHU, SBC e fontes do Nordeste

Copie tudo abaixo da linha e mande para o Lovable. ORSE, EMBASA e SEINFRA-CE já estão cadastradas (a rodada de 08/12 gravou as três); o insert delas abaixo não muda nada se já existirem.

---

## Contexto

O monitor da aba **Bases de Preços** ganhou duas coisas:

1. **Bases com login.** Um modal "Credenciais" guarda usuário e senha das bases que exigem login (por enquanto, o SBC). A senha fica no **Supabase Vault**, só as Edge Functions a leem, e ela nunca volta para o front.
2. **Fontes novas:** `cdhu` e `sbc`. O insert também repete `orse`, `embasa` e `seinfra` com `on conflict do nothing`, por segurança.

O código já está no repositório. **Não reescreva nem altere** estes arquivos:

- `supabase/functions/_shared/basesLogin.ts`
- `supabase/functions/bases-credenciais/index.ts`
- `supabase/functions/bases-coletor-login/index.ts`
- as entradas novas em `supabase/config.toml` (`verify_jwt = false` nas duas funções)
- `src/components/bases/CredenciaisBases.tsx`, `src/lib/basesCredenciais.ts` e o resto do front
- `scripts/bases/*` e `.github/workflows/*`

Falta a migration e publicar as duas Edge Functions.

## 1. Migration

Rode exatamente o SQL abaixo. Se a extensão `supabase_vault` não estiver disponível, **pare e me avise**: não guarde senha em texto puro em lugar nenhum.

```sql
create extension if not exists supabase_vault with schema vault;

-- Fontes novas do monitor (o webhook ignora fonte que não está aqui).
insert into public.bases_fontes (id, nome, url, ativa) values
  ('orse', 'ORSE', 'https://orse.cehop.se.gov.br/', true),
  ('embasa', 'EMBASA', 'https://www.embasa.ba.gov.br/', true),
  ('seinfra', 'SEINFRA-CE', 'https://www.ce.gov.br/seinfra/tabela-de-custos/', true),
  ('cdhu', 'CPOS/CDHU (Boletim)', 'https://app.cdhu.sp.gov.br/boletim/download.php', true),
  ('sbc', 'SBC (Informativo SBC)', 'https://informativosbc.com.br/mgw?wlapp=SBC', true)
on conflict (id) do nothing;

-- Credenciais: só as Edge Functions (service role) acessam. A senha fica no Vault.
create table if not exists public.bases_credenciais (
  fonte_id text primary key references public.bases_fontes(id) on delete cascade,
  usuario text not null,
  segredo_id uuid,
  ativa boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid,
  ultimo_login_ok_em timestamptz,
  ultimo_erro text,
  bloqueada_por_senha boolean not null default false
);
alter table public.bases_credenciais enable row level security;
revoke all on public.bases_credenciais from anon, authenticated;

-- Salva usuário/ativa e, se p_senha não for null, cria ou troca a senha no Vault.
-- Salvar sempre libera o bloqueio por senha recusada.
create or replace function public.bases_credencial_salvar(
  p_fonte text, p_usuario text, p_senha text, p_ativa boolean, p_usuario_id uuid
) returns void
language plpgsql security definer set search_path = public, vault
as $$
declare v_id uuid;
begin
  select segredo_id into v_id from public.bases_credenciais where fonte_id = p_fonte;
  if p_senha is not null then
    if v_id is null then
      v_id := vault.create_secret(p_senha, 'bases_credencial_' || p_fonte || '_' || gen_random_uuid(), 'Senha da base ' || p_fonte);
    else
      perform vault.update_secret(v_id, p_senha);
    end if;
  end if;
  insert into public.bases_credenciais (fonte_id, usuario, segredo_id, ativa, atualizado_em, atualizado_por, bloqueada_por_senha, ultimo_erro)
  values (p_fonte, p_usuario, v_id, p_ativa, now(), p_usuario_id, false, null)
  on conflict (fonte_id) do update set
    usuario = excluded.usuario, segredo_id = excluded.segredo_id, ativa = excluded.ativa,
    atualizado_em = now(), atualizado_por = excluded.atualizado_por,
    bloqueada_por_senha = false, ultimo_erro = null;
end $$;

create or replace function public.bases_credencial_senha(p_fonte text) returns text
language sql security definer set search_path = public, vault
as $$
  select ds.decrypted_secret
  from public.bases_credenciais c join vault.decrypted_secrets ds on ds.id = c.segredo_id
  where c.fonte_id = p_fonte;
$$;

create or replace function public.bases_credencial_remover(p_fonte text) returns void
language plpgsql security definer set search_path = public, vault
as $$
declare v_id uuid;
begin
  select segredo_id into v_id from public.bases_credenciais where fonte_id = p_fonte;
  delete from public.bases_credenciais where fonte_id = p_fonte;
  if v_id is not null then delete from vault.secrets where id = v_id; end if;
end $$;

revoke all on function public.bases_credencial_salvar(text, text, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public.bases_credencial_senha(text) from public, anon, authenticated;
revoke all on function public.bases_credencial_remover(text) from public, anon, authenticated;
grant execute on function public.bases_credencial_salvar(text, text, text, boolean, uuid) to service_role;
grant execute on function public.bases_credencial_senha(text) to service_role;
grant execute on function public.bases_credencial_remover(text) to service_role;
```

## 2. Edge Functions

Publique `bases-credenciais` e `bases-coletor-login` como estão no repositório. As duas usam os secrets que já existem: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e `BASES_WEBHOOK_SECRET`. Não crie secret novo.

- `bases-credenciais`: usuário logado (JWT). Ações `listar`, `salvar`, `remover` e `testar`.
- `bases-coletor-login`: chamada pelo workflow com `X-Webhook-Secret`. Faz o login, lê a versão e manda o resultado para `bases-checagem-webhook`.

## Não faça

- Não crie policy de RLS em `bases_credenciais`. O front não lê essa tabela.
- Não devolva a senha nem o `segredo_id` em nenhuma resposta, e não registre senha nem corpo de requisição em log.
- Não altere `bases-checagem-webhook`, as tabelas `bases_*` existentes, o front, os scripts nem o workflow.

## Para conferir

1. Na aba Bases de Preços, o botão **Credenciais** abre o modal. O SBC aparece editável; FDE e SETOP aparecem desabilitados, com o motivo.
2. Salve usuário e senha do SBC e clique em **Testar login**. Deve aparecer "Login OK.".
3. Em `select * from bases_credenciais`, a linha tem `segredo_id` preenchido e **nenhuma senha legível**.
