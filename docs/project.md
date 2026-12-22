# Project

## Goal
A website for discovering research papers, hosted on GitHub Pages.

## Status
Initial scaffold only (2026-12-21). Requirements not yet defined.

## Open questions
- Who is it for (just the owner, a team, the public)?
- Which fields / sources (arXiv, Semantic Scholar, OpenAlex, PubMed, ...)?
- What does "discovery" mean here: search, daily feeds, recommendations, citation graphs, AI summaries?
- Is data fetched live in the browser, or pre-built on a schedule by GitHub Actions and served as static JSON?
- Any personalization (saved papers, reading lists) and where it is stored (localStorage, the repo, an external service)?
- Is any LLM involved, and if so where do keys live (never in `site/`)?
