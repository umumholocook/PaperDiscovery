// Review pipeline: brief -> retrieve -> screen -> analyse -> validate.
import * as oa from './openalex.js';
import { generateJSON, activeLLM } from './llm.js';

const THIS_YEAR = new Date().getFullYear();

function langRule(lang) {
  return lang === 'zh-TW'
    ? 'Write all prose in Traditional Chinese (繁體中文, Taiwan usage). Keep paper titles, journal names, species names and standard technical terms in their original English.'
    : 'Write all prose in English.';
}

const CITE_RULES = `CITATION RULES (absolute):
- You may cite ONLY papers from the provided list, by their key, e.g. [P3] or [P3, P12].
- Never mention, invent or recall any paper, author or study that is not in the list.
- Put keys in "papers" arrays where the schema has them; inside prose cite as [P3].
- If the list does not support a point, say the evidence is lacking instead of citing.
- Wrap 1-3 key terms per paragraph in **double asterisks** to highlight them. Keep text short: phrases and bullet-sized sentences, no long paragraphs.`;

// ---------- Step 0: research brief ----------
export async function draftBrief({ settings, question, seeds }) {
  const system = `You are a research librarian helping plan a literature review. ${langRule(settings.lang)} Search queries must always be in English.`;
  const prompt = `The user wants a literature review on:
"""${question}"""
${seeds.length ? `They consider these papers on target:\n${seeds.map(s => `- ${s.title} (${s.year}, ${s.journal})`).join('\n')}\n` : ''}
Turn this into a precise research brief. Resolve ambiguity by choosing the most likely meaning and stating it in "scope".
Return JSON:
{
 "title": "short tab title, max 6 words",
 "refinedQuestion": "one precise research question",
 "scope": "1-2 sentences: what is in scope (system, organism, region, time, level)",
 "include": ["topics that must be covered"],
 "exclude": ["topics/meanings to exclude because they would pull in off-target papers"],
 "fields": [{"name": "discipline or angle, e.g. Ecology, Microbiology, Education", "angle": "what this field asks about the topic", "queries": ["2-6 word English search query", "..."]}],
 "foundationalQueries": ["3-5 English queries likely to find the classic, seminal papers"],
 "recentQueries": ["4-6 English queries for current research"]
}
Give 3-6 fields, including at least one less obvious cross-disciplinary angle when it is genuinely relevant. Queries must be specific (avoid single generic words).`;
  const b = await generateJSON({ llm: activeLLM(settings), system, prompt });
  return {
    title: b.title || question.slice(0, 40), refinedQuestion: b.refinedQuestion || question, scope: b.scope || '',
    include: b.include || [], exclude: b.exclude || [],
    fields: (b.fields || []).map(f => ({ name: f.name, angle: f.angle || '', queries: f.queries || [] })),
    foundationalQueries: b.foundationalQueries || [], recentQueries: b.recentQueries || [],
    recentYears: 10, minJournalH: 0,
  };
}

// ---------- Step 1: retrieve ----------
export async function retrieve({ topic, log }) {
  const { brief } = topic;
  const fb = topic.feedback || {};
  const cutoff = THIS_YEAR - (brief.recentYears || 10);
  const pool = new Map();
  const searchLog = [];
  const add = (works, origin) => {
    for (const w of works) {
      if (fb[w.id] === 'down') continue;
      const cur = pool.get(w.id);
      if (cur) { if (!cur.origins.includes(origin)) cur.origins.push(origin); }
      else pool.set(w.id, { ...w, origins: [origin] });
    }
  };
  const run = async (q, kind, filter, sort, field) => {
    const r = await oa.searchWorks(q, { filter, sort, perPage: 25 });
    searchLog.push({ kind, field: field || '', query: q, filter, sort: sort || 'best match', total: r.count, taken: r.works.length });
    add(r.works, field ? `field:${field}` : kind);
    log(`🔎 ${kind}${field ? ` · ${field}` : ''}: “${q}” → ${r.count.toLocaleString()} matches, took ${r.works.length}`);
  };

  for (const q of brief.foundationalQueries) await run(q, 'foundational', `to_publication_date:${cutoff - 1}-12-31`, 'cited_by_count:desc');
  for (const q of brief.recentQueries) await run(q, 'recent', `from_publication_date:${cutoff}-01-01,has_abstract:true`);
  for (const f of brief.fields) for (const q of f.queries) await run(q, 'field', `from_publication_date:${cutoff}-01-01,has_abstract:true`, undefined, f.name);

  // Seeds: user seeds + thumbs-up papers. Expand via references, citing works, related works.
  const seedIds = [...new Set([...(topic.seeds || []).map(s => s.id), ...Object.keys(fb).filter(k => fb[k] === 'up')])];
  if (seedIds.length) {
    const seeds = await oa.worksByIds(seedIds, { peerReviewedOnly: false });
    add(seeds, 'seed');
    const refIds = [...new Set(seeds.flatMap(s => [...s.refs.slice(0, 40), ...s.related]))].filter(id => !pool.has(id));
    const expanded = await oa.worksByIds(refIds.slice(0, 200));
    add(expanded, 'seed-network');
    for (const s of seeds.slice(0, 8)) add(await oa.citingWorks(s.id), 'seed-network');
    searchLog.push({ kind: 'seed expansion', field: '', query: seeds.map(s => s.title).join(' | ').slice(0, 300), filter: 'references, related works, citing works', sort: '', total: refIds.length, taken: expanded.length });
    log(`🌱 Seed expansion from ${seeds.length} paper(s): +${expanded.length} references/related + citing papers`);
  }

  const papers = [...pool.values()];
  const stats = await oa.sourceStats(papers.map(p => p.sourceId));
  for (const p of papers) { p.journalH = stats[p.sourceId]?.h || 0; p.era = p.year < cutoff ? 'foundational' : 'recent'; }
  log(`📚 Candidate pool: ${papers.length} unique peer-reviewed papers`);
  return { papers, searchLog, cutoff };
}

// ---------- Step 2: screen ----------
export async function screen({ topic, settings, papers, log }) {
  const { brief } = topic;
  const fb = topic.feedback || {};
  const system = 'You screen papers for relevance to a literature review. Be strict: papers that merely share a keyword but study a different question score low.';
  const header = `Research question: ${brief.refinedQuestion}
Scope: ${brief.scope}
Must cover: ${brief.include.join('; ')}
Exclude: ${brief.exclude.join('; ')}
Fields/angles: ${brief.fields.map(f => f.name).join(', ')}
${Object.values(fb).includes('down') ? 'The user rejected some papers; be stricter about similar ones.' : ''}`;
  const scores = {};
  const batch = 40;
  for (let i = 0; i < papers.length; i += batch) {
    const chunk = papers.slice(i, i + batch);
    log(`🧪 Screening relevance ${i + 1}-${i + chunk.length} of ${papers.length}…`);
    const list = chunk.map(p => `${p.id} | ${p.title} | ${p.year} | ${p.journal} | ${p.abstract.slice(0, 350)}`).join('\n');
    const prompt = `${header}

Score each paper 0-3: 3 = directly addresses the question; 2 = clearly relevant (important background, method, or cross-field angle); 1 = tangential; 0 = off-topic or a different meaning of the words.
Also assign the best-matching field from the list (or "Other"), and a 6-15 word reason. ${langRule(settings.lang)}
Papers (id | title | year | journal | abstract excerpt):
${list}

Return JSON: {"scores":[{"id":"W123","score":2,"field":"Ecology","why":"..."}]} with one entry per paper.`;
    const r = await generateJSON({ llm: activeLLM(settings), system, prompt, onWait: s => log(`⏳ ${activeLLM(settings).label} is busy or rate-limited, waiting ${s}s…`) });
    for (const s of (Array.isArray(r) ? r : r.scores) || []) scores[s.id] = s;
  }
  for (const p of papers) {
    const s = scores[p.id] || { score: 0, why: '(not scored)' };
    p.relevance = fb[p.id] === 'up' ? 3 : Number(s.score) || 0;
    p.field = s.field || 'Other';
    p.why = s.why || '';
  }
  let kept = papers.filter(p => p.relevance >= 2 || fb[p.id] === 'up');
  if (brief.minJournalH) kept = kept.filter(p => p.era === 'foundational' || fb[p.id] === 'up' || p.journalH >= brief.minJournalH);
  const rank = p => p.relevance * 10 + Math.log10(p.cites + 1) * 2 + Math.log10(p.journalH + 1);
  const found = kept.filter(p => p.era === 'foundational').sort((a, b) => rank(b) - rank(a)).slice(0, 25);
  const recent = kept.filter(p => p.era === 'recent').sort((a, b) => rank(b) - rank(a)).slice(0, 55);
  const selected = [...found, ...recent];
  selected.forEach((p, i) => { p.key = `P${i + 1}`; });
  log(`✅ Kept ${selected.length} papers (${found.length} foundational, ${recent.length} recent) of ${papers.length}`);
  return selected;
}

// ---------- Step 3: analyse ----------
const paperLine = p => `[${p.key}] ${p.authors[0] || 'Unknown'}${p.authorCount > 1 ? ' et al.' : ''} (${p.year}). ${p.title}. ${p.journal}. Cited ${p.cites}×. Field: ${p.field}.\n    Abstract: ${p.abstract.slice(0, 900) || '(no abstract available)'}`;

const SCHEMAS = {
  foundations: `{
 "overview": "2-3 sentences: how the field began",
 "earlyQuestions": [{"question": "what the field first asked", "papers": ["P1"]}],
 "keyFindings": [{"finding": "foundational discovery", "importance": "why later work builds on it", "papers": ["P2"]}],
 "classicPapers": [{"key": "P1", "contribution": "one line"}],
 "timeline": [{"year": 1998, "event": "short milestone", "papers": ["P3"]}]
}`,
  recent: `{
 "overview": "2-3 sentences: where the field is now",
 "themes": [{"theme": "research theme", "field": "discipline", "findings": "new findings/ideas", "limitations": "limitations of these studies", "futureDirections": "proposed next steps", "papers": ["P10"]}],
 "perspectives": [{"field": "discipline/angle", "view": "how this field approaches the topic", "papers": ["P11"]}],
 "keyPapers": [{"key": "P12", "contribution": "one line", "limitation": "one line", "future": "one line"}]
}`,
  synthesis: `{
 "mainFindings": [{"finding": "...", "evidence": "strong|moderate|weak", "papers": ["P1"]}],
 "agreements": [{"claim": "conclusion several studies share", "papers": ["P1", "P2"]}],
 "disagreements": [{"issue": "...", "sideA": "...", "papersA": ["P3"], "sideB": "...", "papersB": ["P4"], "possibleReason": "why they differ"}],
 "complementary": [{"description": "how studies fill each other's gaps", "papers": ["P5", "P6"]}],
 "weakEvidence": [{"claim": "...", "reason": "why the evidence is insufficient", "papers": ["P7"]}],
 "methods": [{"method": "method or tool", "usedFor": "...", "papers": ["P8"]}]
}`,
  outline: `{
 "outline": [{"heading": "section of a review", "points": [{"text": "...", "papers": ["P1"]}]}],
 "summaryTable": [{"aspect": "e.g. Origins, Key mechanisms, Methods, Debates, Gaps", "summary": "...", "papers": ["P2"]}],
 "mindmap": {"label": "topic", "children": [{"label": "branch", "children": [{"label": "leaf [P3]"}]}]},
 "gaps": ["open research gap"]
}`,
};

const TASKS = {
  foundations: 'Using the FOUNDATIONAL papers (and recent ones only for context), explain what the field first asked and the foundational findings later work builds on. 3-6 items per list.',
  recent: 'Using the RECENT papers, describe recent advances: new findings and ideas, their limitations, and proposed future directions, grouped into 4-7 themes; then summarise how each different field/angle approaches the topic; then list 5-10 key papers.',
  synthesis: 'Synthesise ALL papers: main findings with evidence strength, conclusions shared by several studies, conflicting conclusions, complementary studies, claims with insufficient evidence, and main methods/tools. Only claim agreement or conflict when the abstracts actually support it.',
  outline: 'Write an outline of a literature review summarising everything (4-7 headings), a summary table (5-8 rows), a mind map (3 levels, 4-7 branches, short labels, cite keys in leaf labels), and 3-6 research gaps.',
};

export async function analyse({ topic, settings, papers, section, log }) {
  const { brief } = topic;
  const list = papers.map(p => `${p.era === 'foundational' ? 'FOUNDATIONAL' : 'RECENT'} ${paperLine(p)}`).join('\n');
  const system = `You are an expert academic writing a rigorous, readable literature review. ${langRule(settings.lang)}\n${CITE_RULES}`;
  const prompt = `Research question: ${brief.refinedQuestion}
Scope: ${brief.scope}
Fields/angles of interest: ${brief.fields.map(f => `${f.name} (${f.angle})`).join('; ')}

PAPER LIST (the only papers you may cite):
${list}

TASK: ${TASKS[section]}
Return JSON exactly in this shape:
${SCHEMAS[section]}`;
  log(`✍️ Writing ${section}…`);
  return generateJSON({ llm: activeLLM(settings), system, prompt, onWait: s => log(`⏳ ${activeLLM(settings).label} is busy or rate-limited, waiting ${s}s…`) });
}

// ---------- Step 4: validate citations ----------
export function validateCitations(obj, validKeys) {
  const removed = new Set();
  const fixStr = s => s.replace(/\[((?:P\d+[\s,;]*)+)\]/g, (_, inner) => {
    const keys = inner.match(/P\d+/g).filter(k => { if (validKeys.has(k)) return true; removed.add(k); return false; });
    return keys.length ? `[${keys.join(', ')}]` : '';
  });
  const walk = (v, k) => {
    if (typeof v === 'string') {
      if (k === 'key') { const key = v.match(/P\d+/)?.[0]; if (validKeys.has(key)) return key; removed.add(v); return null; }
      if (/^papers/.test(k || '')) return walk([v], k);
      return fixStr(v);
    }
    if (Array.isArray(v)) {
      if (/^papers/.test(k || '')) return v.flatMap(x => String(x).match(/P\d+/g) || [String(x)]).filter(x => { if (validKeys.has(x)) return true; removed.add(x); return false; });
      return v.map(x => walk(x)).filter(x => x !== null);
    }
    if (v && typeof v === 'object') {
      const o = {};
      for (const [kk, vv] of Object.entries(v)) { const w = walk(vv, kk); if (w === null) return null; o[kk] = w; }
      return o;
    }
    return v;
  };
  return { value: walk(obj) ?? {}, removed: [...removed] };
}

export async function runReview({ topic, settings, log, save }) {
  oa.setOpenAlexKey(settings.openalexKey);
  const { papers: pool, searchLog, cutoff } = await retrieve({ topic, log });
  if (!pool.length) throw new Error('No papers found. Try broader queries in the brief.');
  const papers = await screen({ topic, settings, papers: pool, log });
  if (!papers.length) throw new Error('No candidate passed relevance screening. Edit the brief (broaden scope or queries) and re-run.');
  const valid = new Set(papers.map(p => p.key));
  const run = {
    at: new Date().toISOString(), ai: `${activeLLM(settings).label} · ${activeLLM(settings).model}`, cutoff, searchLog, poolSize: pool.length,
    papers: papers.map(({ refs, related, ...p }) => p),
    rejected: pool.filter(p => !valid.has(p.key) || !papers.includes(p)).sort((a, b) => b.relevance - a.relevance || b.cites - a.cites).slice(0, 80)
      .map(p => ({ id: p.id, title: p.title, year: p.year, journal: p.journal, doi: p.doi, relevance: p.relevance, why: p.why })),
    sections: {}, removedCitations: [],
  };
  topic.run = run;
  for (const section of ['foundations', 'recent', 'synthesis', 'outline']) {
    const raw = await analyse({ topic, settings, papers, section, log });
    const { value, removed } = validateCitations(raw, valid);
    run.sections[section] = value;
    if (removed.length) { run.removedCitations.push(...removed.map(k => `${section}:${k}`)); log(`🛡️ Removed ${removed.length} citation(s) not in the paper list from ${section}`); }
    await save();
  }
  log('🎉 Done');
}
