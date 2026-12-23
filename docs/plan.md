# Plan: v1 literature-review site

Status: approved 2026-12-21. Requirements: [requirements.md](requirements.md).

## Architecture
- Static site on GitHub Pages; everything runs in the browser. No server.
- Papers come only from **OpenAlex** (free, CORS-enabled, ~250M works, journal + citation data).
- The LLM (**Gemini or OpenRouter**, key pasted into the browser) never names papers from memory.
  It receives a numbered list of retrieved papers (`P1..Pn`) and may cite only those keys.
- Code validates every citation against that list, removes unknown keys, and renders each kept
  citation with authors, year, journal and DOI link. See [decisions/0002](decisions/0002-retrieval-only-citations.md).
- Peer-review filter: OpenAlex `type:article|review`, source type `journal`, not retracted.

## Pipeline per topic
0. **Research brief** (relevance fix #1): the AI rewrites the question into scope, include/exclude,
   fields/angles and English search queries. The user edits and confirms before anything runs.
1. **Retrieve** a wide candidate pool (~150–250):
   - foundational queries: older than the recent window, sorted by citations;
   - recent queries + per-field queries: last N years (default 10), best match;
   - **seed papers** (relevance fix #2): user-supplied DOIs/titles plus 👍 papers; expand via their
     references, citing papers and OpenAlex related works.
2. **Screen** (relevance fix #3): the AI scores each candidate 0–3 against the brief with a one-line
   "why included"; keep ≥2. 👎/excluded papers are dropped, 👍 always kept.
3. **Analyse** in four calls: foundations, recent research (findings / limitations / future directions /
   cross-field perspectives), synthesis (agree / disagree / complement / contradict / weak evidence /
   methods), outline (summary table + mind map + gaps).
4. **Validate** citations, then save.

## Interface
- One tab per topic; per topic sub-tabs: Brief & search log, Foundations, Recent, Synthesis, Outline, Papers.
- Tables and cards, highlighted keywords, key-paper markers, a references list under every section.
- **Visible, editable search** (relevance fix #4): the search log shows every query, filter and count;
  "Edit brief & re-run" changes them.
- **Per-paper feedback** (relevance fix #5): 👍 / 👎 on every paper, stored with the topic and used by the next run.
- **Adjustable filters** (relevance fix #6): recent-window years and minimum journal h-index in the brief.
- Language setting: English (default) or Traditional Chinese for UI and AI prose; paper titles stay original.

## History
- Saved in the browser (IndexedDB) on every change; export/import JSON.
- Optional sync to a GitHub repo through the contents API with a fine-grained token stored only in the
  browser. The sync repo is configurable, so reviews can live in a separate **private** repo.

## Known limits
- Analysis works from abstracts, so limitations/future directions can be thin; v2 could read OA full text.
- OpenAlex without a key has a small shared daily budget; a free key is recommended (settings).
- Gemini free tier has rate limits and Google may use free-tier prompts to improve its products.

## Relevance test cases
Real complaints go in [relevance-test-cases.md](relevance-test-cases.md); check each release against them.
