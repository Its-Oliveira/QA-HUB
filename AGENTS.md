# Architecture rules

- Fetch full Jira issue details on demand through an authenticated edge function using existing server credentials; keep the listing sync unchanged to avoid schema changes and preserve original descriptions.
- Resolve company-specific Jira description fields through field metadata, prioritizing the problem-description field and falling back to the standard description, because Jira screens can use custom fields instead of the standard one.
- Render Jira descriptions through an allowlisted document tree, never raw HTML, so external issue content cannot execute scripts.- Bases workflow dispatch is pinned server-side to Its-Oliveira/QA-HUB bases-coletor.yml (BASES_GITHUB_TOKEN, fallback GITHUB_TOKEN); never accept repo/workflow/ref from the client, since GITHUB_OWNER/REPO point elsewhere.
- Data tables gate access with public.is_team_member() (team_members table), not USING (true), so only listed team accounts reach shared data; add new users to team_members.
