# Agent instructions for PaperDiscovery

All project knowledge and agent context lives **in this repo**, under `docs/`.
Do not keep project knowledge in local agent memory or in other repos.

Before working:
1. Read `docs/README.md` (index of everything else).
2. Read `docs/project.md` for goals, scope and open questions.
3. Skim `docs/decisions/` for decisions already made; don't re-open them without reason.

While working:
- When you learn something durable (a decision, a constraint, a gotcha, how something works),
  write it into `docs/` in the same change. New decisions get a file in `docs/decisions/`.
- Keep `docs/README.md` index up to date when adding docs.
- Source is `site/`; `scripts/build.sh` builds it to `_site/`, which `.github/workflows/pages.yml` deploys.
- Preview locally with `scripts/preview.sh` and check pages before pushing.
- Never commit secrets. The site is public and static: no server-side code, no private API keys in `site/`.
