// Pure HTML builders for review sections. All untrusted text goes through esc().
import { t } from './i18n.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const paperUrl = p => (p.doi ? `https://doi.org/${p.doi}` : `https://openalex.org/${p.id}`);
const shortAuthor = p => `${(p.authors[0] || 'Unknown').split(' ').pop()}${p.authorCount > 1 ? ' et al.' : ''}`;
export const fullCitation = p =>
  `${p.authors.join(', ')}${p.authorCount > p.authors.length ? ', et al.' : ''} (${p.year}). ${p.title}. ${p.journal}.${p.doi ? ` https://doi.org/${p.doi}` : ''}`;

export function makeCtx(run) {
  const byKey = Object.fromEntries((run?.papers || []).map(p => [p.key, p]));
  const used = new Set();
  const chip = k => {
    const p = byKey[k];
    if (!p) return '';
    used.add(k);
    return `<a class="cite" href="${esc(paperUrl(p))}" target="_blank" rel="noopener" title="${esc(fullCitation(p))}">${esc(shortAuthor(p))} ${p.year}<sup>${k}</sup></a>`;
  };
  const rich = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>')
    .replace(/\[((?:P\d+[\s,;]*)+)\]/g, (_, inner) => inner.match(/P\d+/g).map(chip).join(' '));
  const cites = keys => (keys || []).map(chip).join(' ');
  const refs = () => {
    const list = [...used].map(k => byKey[k]).sort((a, b) => a.year - b.year);
    used.clear();
    if (!list.length) return '';
    return `<details class="refs"><summary>${t('refs')} (${list.length})</summary><ol>${list.map(p =>
      `<li><span class="key">${p.key}</span> ${esc(fullCitation(p))} <a href="${esc(paperUrl(p))}" target="_blank" rel="noopener">↗</a></li>`).join('')}</ol></details>`;
  };
  return { byKey, chip, rich, cites, refs };
}

const table = (cols, rows) => rows?.length
  ? `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : '';
const card = (title, body) => body ? `<section class="card"><h3>${esc(title)}</h3>${body}</section>` : '';
const lead = (c, s) => s ? `<p class="lead">${c.rich(s)}</p>` : '';
const evBadge = e => `<span class="badge ev-${esc((e || '').toLowerCase())}">${esc(e || '?')}</span>`;

export function foundations(s, c) {
  return lead(c, s.overview)
    + card(t('earlyQ'), table([t('earlyQ'), ''], (s.earlyQuestions || []).map(q => [c.rich(q.question), c.cites(q.papers)])))
    + card(t('keyFind'), table([t('keyFind'), t('matters'), ''], (s.keyFindings || []).map(f => [c.rich(f.finding), c.rich(f.importance), c.cites(f.papers)])))
    + card(t('timeline'), (s.timeline || []).length ? `<ol class="timeline">${[...s.timeline].sort((a, b) => a.year - b.year).map(e => `<li><b>${esc(e.year)}</b> ${c.rich(e.event)} ${c.cites(e.papers)}</li>`).join('')}</ol>` : '')
    + card(t('classics'), table(['', t('contribution')], (s.classicPapers || []).map(p => [`⭐ ${c.chip(p.key)}<div class="ptitle">${esc(c.byKey[p.key]?.title)}</div>`, c.rich(p.contribution)])))
    + c.refs();
}

export function recent(s, c) {
  return lead(c, s.overview)
    + card(t('themes'), table([t('theme'), t('findings'), t('limitations'), t('future'), ''], (s.themes || []).map(x => [
      `<b>${c.rich(x.theme)}</b>${x.field ? `<div><span class="tag">${esc(x.field)}</span></div>` : ''}`, c.rich(x.findings), c.rich(x.limitations), c.rich(x.futureDirections), c.cites(x.papers)])))
    + card(t('perspectives'), (s.perspectives || []).length ? `<div class="grid">${s.perspectives.map(p => `<div class="persp"><span class="tag">${esc(p.field)}</span><p>${c.rich(p.view)}</p>${c.cites(p.papers)}</div>`).join('')}</div>` : '')
    + card(t('keyPapers'), table(['', t('contribution'), t('limitations'), t('future')], (s.keyPapers || []).map(p => [
      `⭐ ${c.chip(p.key)}<div class="ptitle">${esc(c.byKey[p.key]?.title)}</div><div class="muted">${esc(c.byKey[p.key]?.journal)}</div>`, c.rich(p.contribution), c.rich(p.limitation), c.rich(p.future)])))
    + c.refs();
}

export function synthesis(s, c) {
  return card(t('mainFind'), table([t('mainFind'), t('evidence'), ''], (s.mainFindings || []).map(f => [c.rich(f.finding), evBadge(f.evidence), c.cites(f.papers)])))
    + card('✅ ' + t('agree'), table([t('agree'), ''], (s.agreements || []).map(a => [c.rich(a.claim), c.cites(a.papers)])))
    + card('⚔️ ' + t('disagree'), table([t('disagree'), t('sideA'), t('sideB'), t('why')], (s.disagreements || []).map(d => [
      `<b>${c.rich(d.issue)}</b>`, `${c.rich(d.sideA)}<div>${c.cites(d.papersA)}</div>`, `${c.rich(d.sideB)}<div>${c.cites(d.papersB)}</div>`, c.rich(d.possibleReason)])))
    + card('🧩 ' + t('complement'), table([t('complement'), ''], (s.complementary || []).map(x => [c.rich(x.description), c.cites(x.papers)])))
    + card('⚠️ ' + t('weak'), table([t('weak'), t('reason'), ''], (s.weakEvidence || []).map(w => [c.rich(w.claim), c.rich(w.reason), c.cites(w.papers)])))
    + card('🔬 ' + t('methods'), table([t('methods'), t('usedFor'), ''], (s.methods || []).map(m => [`<b>${c.rich(m.method)}</b>`, c.rich(m.usedFor), c.cites(m.papers)])))
    + c.refs();
}

const mmNode = (n, c, depth = 0) => `<li><span class="mm-n d${Math.min(depth, 3)}">${c.rich(n.label)}</span>${(n.children || []).length ? `<ul>${n.children.map(x => mmNode(x, c, depth + 1)).join('')}</ul>` : ''}</li>`;

export function outline(s, c) {
  return card(t('mindmap'), s.mindmap ? `<div class="mm-wrap"><ul class="mm">${mmNode(s.mindmap, c)}</ul></div>` : '')
    + card(t('summary'), table([t('aspect'), t('summary'), ''], (s.summaryTable || []).map(r => [`<b>${c.rich(r.aspect)}</b>`, c.rich(r.summary), c.cites(r.papers)])))
    + card(t('outline'), (s.outline || []).length ? `<ol class="outline">${s.outline.map(h => `<li><b>${c.rich(h.heading)}</b><ul>${(h.points || []).map(p => `<li>${c.rich(p.text)} ${c.cites(p.papers)}</li>`).join('')}</ul></li>`).join('')}</ol>` : '')
    + card(t('gaps'), (s.gaps || []).length ? `<ul class="gaps">${s.gaps.map(g => `<li>🔭 ${c.rich(g)}</li>`).join('')}</ul>` : '')
    + c.refs();
}
