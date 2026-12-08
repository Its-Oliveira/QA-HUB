# Prompt para o Lovable: credenciais das bases com login (sem Vault)

A primeira versão usava o Supabase Vault, e o Lovable bloqueia esse SQL ("Agent access to secrets is not allowed"). Nesta versão, a senha é cifrada pelas próprias Edge Functions com AES-256-GCM. A chave fica num secret do projeto, e o banco guarda só o texto cifrado. O modal continua igual: a senha ainda é digitada no QA Hub.

**Antes de mandar:** gere a chave no seu terminal. Ela fica só com você e no secret, nunca no chat do Lovable nem no repositório.

```bash
openssl rand -base64 32
```

Quando o Lovable abrir o formulário do secret `BASES_CREDENCIAIS_CHAVE`, cole a chave lá. Se um dia trocar a chave, as senhas salvas deixam de abrir e é preciso salvá-las de novo no modal.

Copie tudo abaixo da linha e mande para o Lovable.

---

## Contexto

O Vault ficou de fora. A senha das bases com login (por enquanto só o SBC) é cifrada nas Edge Functions com a chave do secret `BASES_CREDENCIAIS_CHAVE`, e a tabela guarda só o texto cifrado. `cdhu` e `sbc` já estão em `bases_fontes`.

O código já está no repositório. **Não reescreva nem altere** estes arquivos:

- `supabase/functions/_shared/basesLogin.ts` e `supabase/functions/_shared/basesCofre.ts`
- `supabase/functions/bases-credenciais/index.ts` e `supabase/functions/bases-coletor-login/index.ts`
- as entradas em `supabase/config.toml` (`verify_jwt = false` nas duas funções)
- o front, `scripts/bases/*` e `.github/workflows/*`

## 1. Secret

Peça para eu cadastrar o secret **`BASES_CREDENCIAIS_CHAVE`** pelo formulário de secrets. Eu colo o valor. Você não precisa ver nem gerar esse valor.

## 2. Migration

Rode exatamente este SQL. Ele não usa Vault nem lê secret nenhum.

```sql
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
```

## 3. Edge Functions

Publique de novo `bases-credenciais` e `bases-coletor-login` como estão no repositório. Elas usam `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `BASES_WEBHOOK_SECRET` e `BASES_CREDENCIAIS_CHAVE`.

## Não faça

- Não crie policy de RLS em `bases_credenciais`. Só as Edge Functions, com service role, acessam a tabela.
- Não devolva `senha_cifrada` nem a senha em nenhuma resposta, e não registre senha nem corpo de requisição em log.
- Não altere `bases-checagem-webhook`, as outras tabelas `bases_*`, o front, os scripts nem o workflow.

## Para conferir

1. Na aba Bases de Preços, o botão **Credenciais** abre o modal. O SBC aparece editável. FDE e SETOP aparecem desabilitados, com o motivo.
2. Salve usuário e senha do SBC e clique em **Testar login**. Deve aparecer "Login OK.".
3. Em `select fonte_id, senha_cifrada from bases_credenciais`, a senha aparece como `v1:...:...`, nunca legível.
