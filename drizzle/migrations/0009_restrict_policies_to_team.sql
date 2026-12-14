CREATE TABLE public.team_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ver propria participacao" ON public.team_members FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
INSERT INTO public.team_members (user_id)
SELECT id FROM auth.users WHERE email IN ('leonardo.tadeu@orcafascio.com','caio.oliveira@orcafascio.com')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_team_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.team_members WHERE user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.is_team_member() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_team_member() TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated users full access reminders" ON public.reminders;
CREATE POLICY "Equipe acesso reminders" ON public.reminders FOR ALL TO authenticated USING ((select public.is_team_member())) WITH CHECK ((select public.is_team_member()));
DROP POLICY IF EXISTS "Authenticated users full access jira_cards" ON public.jira_cards;
CREATE POLICY "Equipe acesso jira_cards" ON public.jira_cards FOR ALL TO authenticated USING ((select public.is_team_member())) WITH CHECK ((select public.is_team_member()));
DROP POLICY IF EXISTS "Authenticated users full access test_entries" ON public.test_entries;
CREATE POLICY "Equipe acesso test_entries" ON public.test_entries FOR ALL TO authenticated USING ((select public.is_team_member())) WITH CHECK ((select public.is_team_member()));
DROP POLICY IF EXISTS "Authenticated users full access automation_tracker" ON public.automation_tracker;
CREATE POLICY "Equipe acesso automation_tracker" ON public.automation_tracker FOR ALL TO authenticated USING ((select public.is_team_member())) WITH CHECK ((select public.is_team_member()));

DROP POLICY IF EXISTS "Read test results" ON public.test_results;
CREATE POLICY "Equipe le test_results" ON public.test_results FOR SELECT TO authenticated USING ((select public.is_team_member()));
DROP POLICY IF EXISTS "Read test runs" ON public.test_runs;
CREATE POLICY "Equipe le test_runs" ON public.test_runs FOR SELECT TO authenticated USING ((select public.is_team_member()));
DROP POLICY IF EXISTS "Ler checagens" ON public.bases_checagens;
CREATE POLICY "Equipe le checagens" ON public.bases_checagens FOR SELECT TO authenticated USING ((select public.is_team_member()));
DROP POLICY IF EXISTS "Ler fontes" ON public.bases_fontes;
CREATE POLICY "Equipe le fontes" ON public.bases_fontes FOR SELECT TO authenticated USING ((select public.is_team_member()));
DROP POLICY IF EXISTS "Ler versoes" ON public.bases_versoes;
CREATE POLICY "Equipe le versoes" ON public.bases_versoes FOR SELECT TO authenticated USING ((select public.is_team_member()));
DROP POLICY IF EXISTS "Ler itens" ON public.bases_itens;
CREATE POLICY "Equipe le itens" ON public.bases_itens FOR SELECT TO authenticated USING ((select public.is_team_member()));
DROP POLICY IF EXISTS "Atualizar versao OrcaFascio" ON public.bases_itens;
CREATE POLICY "Equipe atualiza itens" ON public.bases_itens FOR UPDATE TO authenticated USING ((select public.is_team_member())) WITH CHECK ((select public.is_team_member()));