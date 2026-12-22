# PaperDiscovery

An AI-generated tool for paper discovery, hosted on GitHub Pages.

- Live site: https://umumholocook.github.io/PaperDiscovery/ (after Pages is enabled)
- Site source: [`site/`](site/)
- Project knowledge and agent context: [`docs/`](docs/)

## Layout

| Path | Purpose |
| --- | --- |
| `site/` | Everything published to GitHub Pages. |
| `scripts/build.sh` | Builds `site/` into `_site/`. Same command in CI and locally. |
| `scripts/preview.sh` | Builds, then serves at http://localhost:8000/PaperDiscovery/. |
| `.github/workflows/pages.yml` | Runs `scripts/build.sh` and deploys `_site/` on every push to `main` that touches the site. |
| `docs/` | Project knowledge: goals, architecture, decisions, notes for AI agents. |
| `CLAUDE.md` / `AGENTS.md` | Entry point for AI coding agents; points into `docs/`. |

## One-time setup

In the GitHub repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Commands

```sh
scripts/preview.sh        # local preview at http://localhost:8000/PaperDiscovery/
scripts/preview.sh 9000   # different port
scripts/build.sh          # build only (what CI runs)
```

Deploy on GitHub: push to `main`, or run it by hand from **Actions → Deploy site to GitHub Pages → Run workflow**.
