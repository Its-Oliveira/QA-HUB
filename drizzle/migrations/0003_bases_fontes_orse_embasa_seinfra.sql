insert into public.bases_fontes (id, nome, url, ativa)
values
  ('orse', 'ORSE', 'https://orse.cehop.se.gov.br/', true),
  ('embasa', 'EMBASA', 'https://www.embasa.ba.gov.br/', true),
  ('seinfra', 'SEINFRA-CE', 'https://www.ce.gov.br/seinfra/tabela-de-custos/', true)
on conflict (id) do nothing;

update public.bases_fontes
set ativa = false
where id = 'sinapi';