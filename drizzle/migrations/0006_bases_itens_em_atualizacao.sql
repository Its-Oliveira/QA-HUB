alter table public.bases_itens
  add column if not exists em_atualizacao_desde timestamptz,
  add column if not exists em_atualizacao_por uuid,
  add column if not exists em_atualizacao_referencia text;
grant update (em_atualizacao_desde, em_atualizacao_por, em_atualizacao_referencia)
  on public.bases_itens to authenticated;