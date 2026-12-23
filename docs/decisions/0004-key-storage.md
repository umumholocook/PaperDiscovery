# 0004: Key storage in browser storage, not cookies

Date: 2026-12-21 · Status: accepted

## Decision
- Keys (`geminiKey`, `openrouterKey`, `openalexKey`, `githubToken`) live in `pd.keys`, separate from non-secret prefs (`pd.settings`).
- "Remember keys on this device" (default on) keeps `pd.keys` in `localStorage`; off keeps it in
  `sessionStorage` (cleared when the tab closes, not shared with other tabs).
- Settings has "Forget all keys". Older versions' keys inside `pd.settings` are migrated on load.
- Keys travel in headers only: Gemini `x-goog-api-key`, OpenRouter and OpenAlex `Authorization: Bearer`, GitHub `Authorization: Bearer`.
  Never in URLs (they leak into logs and error messages more easily).
- The tutorial tells users to restrict the Gemini key in Google Cloud to the Generative Language API and to
  the site origin `https://<owner>.github.io/*` (browsers send only the origin as Referer).
- No third-party scripts on the page; all rendered external text goes through `esc()`.

## Why not cookies
Cookies are sent to the site's server on every request; here that server is GitHub Pages, which never needs
the keys. `HttpOnly` cookies only help when a server uses the key; this site has no server and the page
itself must read the key to call the APIs. Cookies don't isolate better than storage on a shared origin.

## Known residual risks
- Anyone or anything with access to the browser profile (shared computer, malware, extensions with
  all-site access) can read stored keys.
- All Pages sites of the same account share the origin `<owner>.github.io` and therefore its storage.
  Don't publish other Pages projects from this account, or move this site to its own (sub)domain.
- Whoever can push to this repo controls the code that handles keys.
