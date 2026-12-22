# 0002: Citations only from retrieved OpenAlex records, validated in code

Date: 2026-12-21 · Status: accepted

## Decision
The LLM is given a numbered list of papers fetched from OpenAlex and must cite them by key (`P12`).
After every LLM call, code removes any key not in the list and records how many were removed.
Only journal articles/reviews (`type:article|review`, `primary_location.source.type:journal`,
`is_retracted:false`) are retrieved.

## Why
The brief forbids fabricated papers absolutely. LLMs invent plausible citations when asked from memory;
restricting them to retrieved, verifiable records and checking in code makes fabrication impossible to
render. OpenAlex's records come from Crossref and publishers, so a separate Crossref check was dropped
as redundant.
