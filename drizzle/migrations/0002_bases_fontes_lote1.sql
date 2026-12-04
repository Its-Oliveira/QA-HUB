insert into public.bases_fontes (id, nome, url, ativa) values
('goinfra-rodoviaria','AGETOP Rodoviária (GOINFRA)','https://goias.gov.br/goinfra/obras-rodoviarias/custos-referenciais/projetos-e-consultoria/projetos-e-consultoria-tabelas/obras-rodoviarias-custo-referencial-de-servicos/',true),
('siurb','SIURB (Prefeitura de SP)','https://prefeitura.sp.gov.br/web/obras/w/tabelas_de_custos/355179',true),
('dersp','DERSP (TPU)','http://200.144.30.103/tpu-internet/',true),
('compesa','COMPESA','https://servicos.compesa.com.br/engenharia/',true),
('agesul','AGESUL','https://www.agesul.ms.gov.br/informativos/boletins/',true),
('sedop','SEDOP (SEOP-PA)','https://www.seop.pa.gov.br/planilha-de-custo-0',true)
on conflict (id) do nothing;

update public.bases_fontes
set url = 'https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes-118/'
where id = 'goinfra-civil';