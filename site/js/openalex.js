// OpenAlex client. Only peer-reviewed journal articles/reviews, never retracted.
const BASE = 'https://api.openalex.org';
const SELECT = 'id,doi,display_name,publication_year,cited_by_count,authorships,primary_location,type,abstract_inverted_index,referenced_works,related_works';
export const PEER_REVIEWED = 'type:article|review,primary_location.source.type:journal,is_retracted:false';

let apiKey = '';
export const setOpenAlexKey = k => { apiKey = (k || '').trim(); };

async function get(path, params = {}) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') u.searchParams.set(k, v);
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(u, apiKey ? { headers: { Authorization: `Bearer ${apiKey}` } } : undefined);
    if (r.status === 429 && attempt < 2) { await new Promise(x => setTimeout(x, 2000 * (attempt + 1))); continue; }
    if (r.status === 404) return null;
    if (!r.ok) {
      const body = (await r.text()).slice(0, 300);
      throw new Error(r.status === 429 ? `OpenAlex daily budget used up. Add a free OpenAlex API key in Settings. (${body})` : `OpenAlex ${r.status}: ${body}`);
    }
    return r.json();
  }
}

const shortId = id => (id || '').replace('https://openalex.org/', '');

function abstractOf(inv) {
  if (!inv) return '';
  const words = [];
  for (const [w, pos] of Object.entries(inv)) for (const p of pos) words[p] = w;
  return words.filter(Boolean).join(' ');
}

export function normalize(w) {
  const src = w.primary_location?.source || {};
  const authors = (w.authorships || []).map(a => a.author?.display_name).filter(Boolean);
  return {
    id: shortId(w.id),
    doi: w.doi ? w.doi.replace('https://doi.org/', '') : '',
    title: w.display_name || '(untitled)',
    year: w.publication_year,
    cites: w.cited_by_count || 0,
    authors: authors.slice(0, 6),
    authorCount: authors.length,
    journal: src.display_name || '',
    sourceId: shortId(src.id),
    type: w.type,
    abstract: abstractOf(w.abstract_inverted_index),
    refs: (w.referenced_works || []).map(shortId),
    related: (w.related_works || []).map(shortId),
  };
}

export async function searchWorks(query, { filter = '', sort, perPage = 25 } = {}) {
  const d = await get('/works', { search: query, filter: [PEER_REVIEWED, filter].filter(Boolean).join(','), sort, per_page: perPage, select: SELECT });
  return { count: d?.meta?.count || 0, works: (d?.results || []).map(normalize) };
}

export async function worksByIds(ids, { peerReviewedOnly = true } = {}) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const filter = [`openalex:${chunk.join('|')}`, peerReviewedOnly ? PEER_REVIEWED : ''].filter(Boolean).join(',');
    const d = await get('/works', { filter, per_page: 50, select: SELECT });
    out.push(...(d?.results || []).map(normalize));
  }
  return out;
}

export async function citingWorks(id, perPage = 15) {
  const d = await get('/works', { filter: `cites:${id},${PEER_REVIEWED}`, sort: 'cited_by_count:desc', per_page: perPage, select: SELECT });
  return (d?.results || []).map(normalize);
}

// Resolve a user-entered seed: DOI, doi.org URL, OpenAlex ID, or a title.
export async function resolveSeed(text) {
  const t = text.trim();
  if (!t) return null;
  const doi = t.match(/10\.\d{4,9}\/\S+/);
  if (doi) { const w = await get(`/works/doi:${doi[0].replace(/[.,;]$/, '')}`, { select: SELECT }); return w ? normalize(w) : null; }
  const oa = t.match(/\bW\d{4,}\b/);
  if (oa) { const w = await get(`/works/${oa[0]}`, { select: SELECT }); return w ? normalize(w) : null; }
  const d = await get('/works', { search: t, per_page: 1, select: SELECT });
  return d?.results?.[0] ? normalize(d.results[0]) : null;
}

export async function sourceStats(ids) {
  const out = {};
  const uniq = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 50) {
    const d = await get('/sources', { filter: `openalex:${uniq.slice(i, i + 50).join('|')}`, per_page: 50, select: 'id,summary_stats' });
    for (const s of d?.results || []) out[shortId(s.id)] = { h: s.summary_stats?.h_index || 0, if2: s.summary_stats?.['2yr_mean_citedness'] || 0 };
  }
  return out;
}
