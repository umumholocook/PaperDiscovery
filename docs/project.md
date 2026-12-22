# Project

## Goal
A personal, free website that writes an AI-assisted literature review for a topic the owner
enters: foundations, recent research, synthesis, and an outline, with only real, peer-reviewed,
cited papers. Full requirements: [requirements.md](requirements.md).

## Status
- 2026-12-21: scaffold deployed to https://umumholocook.github.io/PaperDiscovery/.
- 2026-12-21: requirements captured. Architecture not yet chosen (see open questions).

## Open questions
- Which LLM runs the analysis, given "free": a free-tier API key in the browser, local Ollama,
  a paid Claude key, or Claude Code running locally?
- Output language: Traditional Chinese, English, or Chinese text with original English titles?
- Where history is stored: browser only, or also synced into this repo (public repo means
  public reviews)?
