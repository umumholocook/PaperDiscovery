import { t, setLang } from './i18n.js';
import * as store from './store.js';
import * as oa from './openalex.js';
import { listModels, activeProvider, PROVIDERS } from './llm.js';
import { draftBrief, runReview } from './pipeline.js';
import * as R from './render.js';
import { tutorialView, handlers as tutHandlers } from './tutorial.js';

const TUTORIAL = '__tutorial';

const $ = s => document.querySelector(s);
const esc = R.esc;
let settings = store.loadSettings();
let topics = [];
let activeId = null;           // null = new-topic view
const sectionOf = {};          // topicId -> active section
const busy = new Set();        // topicIds with work in progress

setLang(settings.lang);
oa.setOpenAlexKey(settings.openalexKey);

// ---------- persistence ----------
const syncTimers = {};
async function save(topic) {
  topic.updatedAt = new Date().toISOString();
  await store.putTopic(topic);
  if (store.syncEnabled(settings)) {
    clearTimeout(syncTimers[topic.id]);
    syncTimers[topic.id] = setTimeout(() => store.pushTopic(settings, topic).then(() => setSync('synced')).catch(e => setSync('fail', e)), 1500);
  }
}
function setSync(state, err) {
  const el = $('#sync');
  el.textContent = state === 'synced' ? `☁️ ${t('synced')}` : state === 'fail' ? `⚠️ ${t('syncFail')}` : '';
  el.title = err ? String(err.message || err) : '';
}
async function pullRemote() {
  if (!store.syncEnabled(settings)) return;
  try {
    const remote = await store.pullTopics(settings);
    let changed = false;
    for (const r of remote) {
      const l = topics.find(x => x.id === r.id);
      if (!l || (r.updatedAt || '') > (l.updatedAt || '')) { await store.putTopic(r); changed = true; }
    }
    if (changed) topics = await store.listTopics();
    setSync('synced');
    render();
  } catch (e) { setSync('fail', e); }
}

// ---------- rendering ----------
function render() {
  document.title = 'Paper Discovery';
  $('#btn-settings').textContent = '⚙️ ' + t('settings');
  $('#btn-tutorial').textContent = '📖 ' + t('tutorial');
  $('#tabs').innerHTML = topics.map(tp => `<button class="tab ${tp.id === activeId ? 'active' : ''}" data-tab="${tp.id}" title="${esc(tp.question)}">${busy.has(tp.id) ? '⏳ ' : tp.status === 'error' ? '⚠️ ' : ''}${esc(tp.title || 'Untitled')}</button>`).join('')
    + `<button class="tab new ${activeId === null ? 'active' : ''}" data-tab="">${t('newTopic')}</button>`;
  const topic = topics.find(x => x.id === activeId);
  $('#main').innerHTML = activeId === TUTORIAL ? tutorialView(settings) : topic ? topicView(topic) : newView();
}

function newView() {
  return `${activeProvider(settings) ? '' : `<div class="notice">🔑 ${t('needKeyTut')} <button class="primary" data-act="tutorial">📖 ${t('tutorial')}</button></div>`}
  ${topics.length ? '' : `<p class="lead">${t('welcome')}</p>`}
  <section class="card form">
    <h2>${t('askTitle')}</h2><p class="muted">${t('askHelp')}</p>
    <label>${t('question')}<textarea id="q" rows="3" placeholder="${esc(t('questionPh'))}"></textarea></label>
    <label>${t('seeds')}<textarea id="seeds" rows="3" placeholder="10.1038/s41396-018-0323-6"></textarea><small>${t('seedsHelp')}</small></label>
    <button class="primary" data-act="draft">${t('draftBrief')}</button>
    <div id="new-status" class="muted"></div>
  </section>`;
}

function topicView(tp) {
  if (busy.has(tp.id) || tp.status === 'running') return progressView(tp);
  if (tp.status === 'brief' || !tp.run) return briefForm(tp) + errorBox(tp) + (tp.log?.length ? logBox(tp) : '');
  const sec = sectionOf[tp.id] || 'found';
  const secs = [['brief', t('secBrief')], ['found', t('secFound')], ['recent', t('secRecent')], ['synth', t('secSynth')], ['outline', t('secOutline')], ['papers', t('secPapers')]];
  const c = R.makeCtx(tp.run);
  const s = tp.run.sections || {};
  let body;
  try { body = {
    brief: () => briefSummary(tp),
    found: () => s.foundations ? R.foundations(s.foundations, c) : '',
    recent: () => s.recent ? R.recent(s.recent, c) : '',
    synth: () => s.synthesis ? R.synthesis(s.synthesis, c) : '',
    outline: () => s.outline ? R.outline(s.outline, c) : '',
    papers: () => papersView(tp),
  }[sec](); } catch (e) { body = `<div class="notice error">${t('badSection')} (${esc(e.message)})</div>`; }
  return `<div class="topic-head"><div><h2>${esc(tp.title)}</h2><p class="muted">${esc(tp.brief.refinedQuestion)}</p></div>
    <div class="actions"><button data-act="edit">${t('editRerun')}</button><button data-act="rerun">${t('rerun')}</button><button class="danger" data-act="delete">${t('del')}</button></div></div>
    ${errorBox(tp)}
    <nav class="subtabs">${secs.map(([k, l]) => `<button class="${k === sec ? 'active' : ''}" data-sec="${k}">${l}</button>`).join('')}</nav>
    <div class="section">${body || '<p class="muted">—</p>'}</div>`;
}

const errorBox = tp => tp.error ? `<div class="notice error"><b>${t('errorTitle')}:</b> ${esc(tp.error)}</div>` : '';
const logBox = tp => `<section class="card"><h3>${t('progress')}</h3><ol class="log">${(tp.log || []).map(l => `<li>${esc(l)}</li>`).join('')}</ol></section>`;
function progressView(tp) {
  return `<div class="topic-head"><div><h2>⏳ ${esc(tp.title)}</h2><p class="muted">${esc(tp.brief?.refinedQuestion || tp.question)}</p></div></div>${logBox(tp)}`;
}

const lines = a => esc((a || []).join('\n'));
function briefForm(tp) {
  const b = tp.brief || { fields: [], include: [], exclude: [], foundationalQueries: [], recentQueries: [], recentYears: 10, minJournalH: 0 };
  return `<section class="card form brief">
    <h2>${t('briefTitle')}</h2><p class="muted">${t('briefHelp')}</p>
    <p class="muted">“${esc(tp.question)}”${(tp.seeds || []).length ? ` · 🌱 ${tp.seeds.map(s => esc(s.title)).join(' · ')}` : ''}</p>
    <div class="row"><label>${t('tabTitle')}<input id="b-title" value="${esc(tp.title)}"></label></div>
    <label>${t('refined')}<textarea id="b-q" rows="2">${esc(b.refinedQuestion)}</textarea></label>
    <label>${t('scope')}<textarea id="b-scope" rows="2">${esc(b.scope)}</textarea></label>
    <div class="row"><label>${t('include')}<textarea id="b-inc" rows="4">${lines(b.include)}</textarea></label>
    <label>${t('exclude')}<textarea id="b-exc" rows="4">${lines(b.exclude)}</textarea></label></div>
    <div class="row"><label>${t('foundQ')}<textarea id="b-fq" rows="4">${lines(b.foundationalQueries)}</textarea></label>
    <label>${t('recentQ')}<textarea id="b-rq" rows="4">${lines(b.recentQueries)}</textarea></label></div>
    <h3>${t('fields')}</h3>
    <div id="b-fields">${b.fields.map(fieldRow).join('')}</div>
    <button data-act="add-field">${t('addField')}</button>
    <div class="row"><label>${t('recentYears')}<input id="b-years" type="number" min="1" max="50" value="${b.recentYears || 10}"></label>
    <label>${t('minH')}<input id="b-h" type="number" min="0" step="10" value="${b.minJournalH || 0}"></label></div>
    <div class="actions"><button class="primary" data-act="run">${t('runReview')}</button>${tp.run ? '' : `<button class="danger" data-act="delete">${t('del')}</button>`}</div>
  </section>`;
}
const fieldRow = f => `<div class="field-row"><label>${t('fieldName')}<input class="f-name" value="${esc(f.name)}"></label>
  <label>${t('angle')}<input class="f-angle" value="${esc(f.angle)}"></label>
  <label>${t('queries')}<textarea class="f-q" rows="2">${lines(f.queries)}</textarea></label>
  <button class="link" data-act="rm-field">${t('remove')}</button></div>`;

function readBrief(tp) {
  const ls = id => $(id).value.split('\n').map(s => s.trim()).filter(Boolean);
  tp.title = $('#b-title').value.trim() || tp.title;
  tp.brief = {
    ...tp.brief,
    refinedQuestion: $('#b-q').value.trim(), scope: $('#b-scope').value.trim(),
    include: ls('#b-inc'), exclude: ls('#b-exc'), foundationalQueries: ls('#b-fq'), recentQueries: ls('#b-rq'),
    fields: [...document.querySelectorAll('.field-row')].map(r => ({
      name: r.querySelector('.f-name').value.trim(), angle: r.querySelector('.f-angle').value.trim(),
      queries: r.querySelector('.f-q').value.split('\n').map(s => s.trim()).filter(Boolean),
    })).filter(f => f.name),
    recentYears: Math.max(1, +$('#b-years').value || 10), minJournalH: Math.max(0, +$('#b-h').value || 0),
  };
}

function briefSummary(tp) {
  const b = tp.brief, r = tp.run;
  const removed = r.removedCitations?.length || 0;
  return `<section class="card"><h3>${t('briefTitle')}</h3>
    <p><b>${t('scope')}:</b> ${esc(b.scope)}</p>
    <div class="row"><div><b>${t('include')}</b><ul>${b.include.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div><b>${t('exclude')}</b><ul>${b.exclude.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
    <p>${b.fields.map(f => `<span class="tag" title="${esc(f.angle)}">${esc(f.name)}</span>`).join(' ')}</p>
    ${(tp.seeds || []).length ? `<p>🌱 ${tp.seeds.map(s => esc(s.title)).join(' · ')}</p>` : ''}</section>
  <div class="notice">🛡️ ${t('peerNote')} ${removed ? `<b>${removed}</b> ${t('removed')}` : t('noneRemoved')}
    <br>📚 ${r.poolSize} ${t('pool')} → ${r.papers.length} ${t('kept')} · ${new Date(r.at).toLocaleString()}${r.ai ? ` · 🤖 ${esc(r.ai)}` : ''}</div>
  <section class="card"><h3>${t('searchLog')}</h3><div class="tw"><table><thead><tr><th>${t('kind')}</th><th>${t('query')}</th><th>${t('filter')}</th><th>${t('matches')}</th><th>${t('taken')}</th></tr></thead><tbody>
    ${r.searchLog.map(l => `<tr><td>${esc(l.kind)}${l.field ? `<div class="tag">${esc(l.field)}</div>` : ''}</td><td>${esc(l.query)}</td><td class="muted small">${esc(l.filter)}${l.sort ? ` · ${esc(l.sort)}` : ''}</td><td>${(l.total || 0).toLocaleString()}</td><td>${l.taken}</td></tr>`).join('')}
  </tbody></table></div></section>`;
}

function fbButtons(tp, id) {
  const f = tp.feedback?.[id];
  return `<span class="fb"><button class="${f === 'up' ? 'on' : ''}" data-fb="up" data-id="${id}" title="${t('up')}">👍</button><button class="${f === 'down' ? 'on' : ''}" data-fb="down" data-id="${id}" title="${t('down')}">👎</button></span>`;
}
function papersView(tp) {
  const r = tp.run;
  const row = p => `<tr class="${tp.feedback?.[p.id] === 'down' ? 'dim' : ''}"><td>${fbButtons(tp, p.id)}</td><td><span class="key">${p.key || ''}</span></td>
    <td><a href="${esc(R.paperUrl(p))}" target="_blank" rel="noopener">${esc(p.title)}</a><div class="muted small">${esc((p.authors || []).slice(0, 3).join(', '))}${p.authorCount > 3 ? ' et al.' : ''}</div></td>
    <td>${p.year}</td><td>${esc(p.journal)}${p.journalH ? `<div class="muted small">h=${p.journalH}</div>` : ''}</td><td>${p.cites ?? ''}</td>
    <td>${p.era ? `<span class="tag">${p.era === 'foundational' ? '🏛️' : '🆕'} ${esc(p.field || '')}</span>` : ''}</td><td><span class="rel r${p.relevance}">${p.relevance}</span></td><td class="small">${esc(p.why)}</td></tr>`;
  const head = `<thead><tr><th></th><th></th><th>${t('titleCol')}</th><th>${t('year')}</th><th>${t('journal')}</th><th>${t('cites')}</th><th>${t('field')}</th><th>${t('relevance')}</th><th>${t('whyIncl')}</th></tr></thead>`;
  return `<section class="card"><h3>${t('papers')} (${r.papers.length})</h3><div class="tw"><table class="papers">${head}<tbody>${r.papers.map(row).join('')}</tbody></table></div></section>
    <section class="card"><details><summary><b>${t('notSelected')} (${(r.rejected || []).length})</b></summary><div class="tw"><table class="papers">${head}<tbody>${(r.rejected || []).map(row).join('')}</tbody></table></div></details></section>`;
}

// ---------- actions ----------
const newId = () => new Date().toISOString().slice(0, 10) + '-' + Math.random().toString(36).slice(2, 8);
const findTopic = () => topics.find(x => x.id === activeId);

async function doDraft() {
  const question = $('#q').value.trim();
  if (!question) return $('#q').focus();
  if (!activeProvider(settings)) { activeId = TUTORIAL; return render(); }
  const status = $('#new-status');
  const btn = document.querySelector('[data-act="draft"]');
  btn.disabled = true; btn.textContent = t('drafting');
  try {
    const seeds = [];
    for (const line of $('#seeds').value.split('\n').map(s => s.trim()).filter(Boolean)) {
      status.textContent = `🌱 ${line}`;
      const w = await oa.resolveSeed(line);
      if (w) seeds.push({ id: w.id, title: w.title, year: w.year, journal: w.journal, doi: w.doi });
    }
    status.textContent = '🧠 …';
    const brief = await draftBrief({ settings, question, seeds });
    const tp = { id: newId(), title: brief.title, question, seeds, brief, status: 'brief', feedback: {}, run: null, log: [], createdAt: new Date().toISOString() };
    topics.push(tp); activeId = tp.id;
    await save(tp); render();
  } catch (e) {
    status.innerHTML = `<span class="error">${esc(e.message)}</span>`;
    btn.disabled = false; btn.textContent = t('draftBrief');
  }
}

async function doRun(tp) {
  if (!activeProvider(settings)) return openSettings();
  busy.add(tp.id); tp.status = 'running'; tp.error = ''; tp.log = [];
  const log = msg => { tp.log.push(msg); if (activeId === tp.id) { const el = document.querySelector('.log'); if (el) { el.insertAdjacentHTML('beforeend', `<li>${esc(msg)}</li>`); el.lastElementChild.scrollIntoView({ block: 'nearest' }); } } };
  await save(tp); render();
  try {
    await runReview({ topic: tp, settings, log, save: () => save(tp) });
    tp.status = 'done'; sectionOf[tp.id] = 'found';
  } catch (e) {
    tp.error = e.message; tp.status = tp.run?.sections?.foundations ? 'done' : 'brief';
    log(`❌ ${e.message}`);
  }
  busy.delete(tp.id);
  await save(tp); render();
}

async function doDelete(tp) {
  if (!confirm(t('confirmDel'))) return;
  topics = topics.filter(x => x.id !== tp.id);
  await store.deleteTopicLocal(tp.id);
  if (store.syncEnabled(settings)) store.deleteTopicRemote(settings, tp.id).catch(e => setSync('fail', e));
  activeId = topics.at(-1)?.id ?? null;
  render();
}

document.addEventListener('click', async e => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.tab !== undefined) { activeId = el.dataset.tab || null; render(); window.scrollTo(0, 0); return; }
  if (el.dataset.sec) { sectionOf[activeId] = el.dataset.sec; render(); return; }
  if (el.dataset.fb) {
    const tp = findTopic(); tp.feedback ||= {};
    tp.feedback[el.dataset.id] = tp.feedback[el.dataset.id] === el.dataset.fb ? undefined : el.dataset.fb;
    if (!tp.feedback[el.dataset.id]) delete tp.feedback[el.dataset.id];
    await save(tp); render(); return;
  }
  const tp = findTopic();
  switch (el.dataset.act) {
    case 'settings': return openSettings();
    case 'tutorial': activeId = TUTORIAL; render(); window.scrollTo(0, 0); return;
    case 'tut-done': activeId = null; render(); window.scrollTo(0, 0); return;
    case 'tut-gemini': case 'tut-openrouter': case 'tut-oa': case 'tut-oa-email': case 'tut-gh': {
      el.disabled = true;
      try {
        const patch = await tutHandlers[el.dataset.act]();
        if (patch) { store.saveSettings({ ...settings, ...patch }); settings = store.loadSettings(); oa.setOpenAlexKey(settings.openalexKey); if (patch.githubToken) pullRemote(); }
      } catch (err) { alert(err.message); }
      el.disabled = false; return;
    }
    case 'draft': return doDraft();
    case 'add-field': $('#b-fields').insertAdjacentHTML('beforeend', fieldRow({ name: '', angle: '', queries: [] })); return;
    case 'rm-field': el.closest('.field-row').remove(); return;
    case 'run': readBrief(tp); return doRun(tp);
    case 'edit': tp.status = 'brief'; return render();
    case 'rerun': return doRun(tp);
    case 'delete': return doDelete(tp);
  }
});

// ---------- settings ----------
const providerFields = (p, id, label, help) => `<div class="provider">
    <label>${label}<input id="${id}" type="password" autocomplete="off" value="${esc(settings[PROVIDERS[p].keyField])}"><small>${help}</small></label>
    <div class="row"><label>${PROVIDERS[p].label} ${t('sModel')}<input id="s-${p}-model" value="${esc(settings[PROVIDERS[p].modelField])}"></label>
      <button type="button" data-load="${p}">${t('sLoadModels')}</button></div>
    <select id="s-${p}-pick" aria-label="${PROVIDERS[p].label} ${t('sModel')}" hidden></select><div id="s-${p}-msg" class="small error"></div></div>`;

function openSettings() {
  const d = $('#settings');
  d.innerHTML = `<form method="dialog" class="form">
    <h2>⚙️ ${t('settings')}</h2>
    <p><button type="button" value="cancel" id="s-tut">📖 ${t('tutorial')}</button></p>
    <h3>${t('sAI')}</h3><p class="muted small">${t('sAIHelp')}</p>
    ${providerFields('gemini', 's-gk', t('sGemini'), t('sGeminiHelp'))}
    ${providerFields('openrouter', 's-ork', t('sOpenRouter'), t('sOpenRouterHelp'))}
    <fieldset id="s-provider"><legend>${t('sUse')}</legend>${Object.entries(PROVIDERS).map(([k, p]) =>
      `<label class="check"><input type="radio" name="provider" value="${k}"> ${p.label}</label>`).join('')}</fieldset>
    <p id="s-active" class="small"></p>
    <hr>
    <label>${t('sLang')}<select id="s-lang"><option value="en">English</option><option value="zh-TW">繁體中文</option></select></label>
    <label>${t('sOA')}<input id="s-oa" type="password" autocomplete="off" value="${esc(settings.openalexKey)}"><small>${t('sOAHelp')}</small></label>
    <hr>
    <label>${t('sGH')}<input id="s-gh" type="password" autocomplete="off" value="${esc(settings.githubToken)}"><small>${t('sGHHelp')}</small></label>
    <div class="row"><label>${t('sRepo')}<input id="s-repo" value="${esc(settings.syncRepo)}"><small>${t('sRepoHelp')}</small></label>
      <label>${t('sBranch')}<input id="s-branch" value="${esc(settings.syncBranch)}"></label></div>
    <label class="check"><input id="s-remember" type="checkbox" ${settings.rememberKeys ? 'checked' : ''}> ${t('sRemember')}<small>${t('sRememberHelp')}</small></label>
    <p><button type="button" class="danger" id="s-forget">${t('sForget')}</button></p>
    <hr>
    <div class="actions"><button type="button" id="s-export">${t('export')}</button>
      <label class="button">${t('import')}<input id="s-import" type="file" accept="application/json" hidden></label>
      <button type="button" id="s-sync">${t('syncNow')}</button></div>
    <div id="s-status" class="muted"></div>
    <div class="actions end"><button value="cancel">${t('close')}</button><button class="primary" id="s-save" value="save">${t('save')}</button></div>
  </form>`;
  $('#s-lang').value = settings.lang;
  $('#s-forget').onclick = () => {
    if (!confirm(t('sForgetConfirm'))) return;
    settings = store.forgetKeys(settings); store.saveSettings(settings); oa.setOpenAlexKey('');
    for (const id of ['#s-gk', '#s-ork', '#s-oa', '#s-gh']) $(id).value = '';
    showProvider();
    $('#s-status').textContent = '✓ ' + t('sForgotten');
  };
  $('#s-tut').onclick = () => { d.close(); activeId = TUTORIAL; render(); };
  // The chooser matters only when both keys are filled in; otherwise the one with a key is used.
  let choice = activeProvider(settings) || 'gemini';
  const showProvider = () => {
    const s = { provider: choice, geminiKey: $('#s-gk').value.trim(), openrouterKey: $('#s-ork').value.trim() };
    const active = activeProvider(s);
    $('#s-provider').hidden = !(s.geminiKey && s.openrouterKey);
    d.querySelectorAll('[name="provider"]').forEach(r => { r.checked = r.value === active; });
    $('#s-active').textContent = active ? `🤖 ${t('sActive')}: ${PROVIDERS[active].label}` : `🔑 ${t('sNoAI')}`;
  };
  d.querySelectorAll('[name="provider"]').forEach(r => { r.onchange = () => { choice = r.value; showProvider(); }; });
  $('#s-gk').oninput = $('#s-ork').oninput = showProvider;
  showProvider();
  d.querySelectorAll('[data-load]').forEach(btn => {
    btn.onclick = async () => {
      const p = btn.dataset.load, out = $(`#s-${p}-msg`);
      btn.disabled = true; out.textContent = '…';
      try {
        const ms = await listModels(p, $('#s-gk').value.trim());
        const sel = $(`#s-${p}-pick`);
        const opts = list => list.map(m => `<option value="${esc(m.id)}">${esc(m.id)}${m.note && !m.free ? ` (${esc(m.note)})` : ''}</option>`).join('');
        const free = ms.filter(m => m.free), rest = ms.filter(m => !m.free);
        sel.innerHTML = `<option value="">${t('sPick')} (${ms.length})</option>` + (free.length ? `<optgroup label="${t('sFree')}">${opts(free)}</optgroup><optgroup label="${t('sPaid')}">${opts(rest)}</optgroup>` : opts(rest));
        sel.hidden = false; out.textContent = '';
        sel.onchange = () => { if (sel.value) $(`#s-${p}-model`).value = sel.value; };
      } catch (err) { out.textContent = err.message; }
      btn.disabled = false;
    };
  });
  $('#s-export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ topics }, null, 1)], { type: 'application/json' }));
    a.download = `paper-discovery-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $('#s-import').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    const data = JSON.parse(await f.text());
    for (const tp of data.topics || []) await store.putTopic(tp);
    topics = await store.listTopics(); render(); $('#s-status').textContent = `✓ ${(data.topics || []).length}`;
  };
  $('#s-sync').onclick = async () => { applySettings(); await pullRemote(); for (const tp of topics) await store.pushTopic(settings, tp).catch(err => setSync('fail', err)); $('#s-status').textContent = $('#sync').textContent; };
  $('#s-save').onclick = () => { applySettings(); render(); pullRemote(); };
  d.showModal();
}
function applySettings() {
  settings = {
    ...settings, provider: document.querySelector('[name="provider"]:checked')?.value || settings.provider,
    geminiKey: $('#s-gk').value.trim(), geminiModel: $('#s-gemini-model').value.trim() || PROVIDERS.gemini.defaultModel,
    openrouterKey: $('#s-ork').value.trim(), openrouterModel: $('#s-openrouter-model').value.trim() || PROVIDERS.openrouter.defaultModel,
    lang: $('#s-lang').value, openalexKey: $('#s-oa').value.trim(), githubToken: $('#s-gh').value.trim(),
    syncRepo: $('#s-repo').value.trim(), syncBranch: $('#s-branch').value.trim() || 'main',
    rememberKeys: $('#s-remember').checked,
  };
  store.saveSettings(settings); setLang(settings.lang); oa.setOpenAlexKey(settings.openalexKey);
}

// ---------- boot ----------
(async () => {
  topics = await store.listTopics();
  for (const tp of topics) if (tp.status === 'running') { tp.status = tp.run?.sections?.foundations ? 'done' : 'brief'; tp.error = 'Interrupted (page was closed during the run). Re-run to finish.'; await store.putTopic(tp); }
  activeId = topics.at(-1)?.id ?? (activeProvider(settings) ? null : TUTORIAL);
  render();
  pullRemote();
})();
