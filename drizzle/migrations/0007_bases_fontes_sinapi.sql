insert into public.bases_fontes (id, nome, url, ativa) values
  ('sinapi', 'SINAPI (CAIXA)', 'https://www.caixa.gov.br/site/Paginas/downloads.aspx', true)
on conflict (id) do nothing;