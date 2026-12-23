import { PROVIDERS, activeProvider } from './llm.js';

// Persistence: settings in localStorage, topics in IndexedDB, optional GitHub sync.
// Settings: non-secret prefs in localStorage ('pd.settings'); keys in 'pd.keys', kept in
// localStorage when "remember keys" is on, otherwise in sessionStorage (gone when the tab closes).
const SETTINGS_KEY = 'pd.settings';
const KEYS_KEY = 'pd.keys';
const SECRETS = ['geminiKey', 'openrouterKey', 'openalexKey', 'githubToken'];

export function loadSettings() {
  const prefs = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  // Migrate: older versions kept keys inside pd.settings.
  const legacy = Object.fromEntries(SECRETS.filter(k => prefs[k]).map(k => [k, prefs[k]]));
  const keys = { ...legacy, ...JSON.parse(localStorage.getItem(KEYS_KEY) || sessionStorage.getItem(KEYS_KEY) || '{}') };
  const s = {
    provider: '', geminiKey: '', geminiModel: PROVIDERS.gemini.defaultModel,
    openrouterKey: '', openrouterModel: PROVIDERS.openrouter.defaultModel, lang: 'en', rememberKeys: true,
    openalexKey: '', githubToken: '', syncRepo: '', syncBranch: 'main',
    ...prefs, ...keys,
  };
  if (s.geminiModel === 'gemini-2.5-flash') s.geminiModel = PROVIDERS.gemini.defaultModel; // old default, retired by Google
  if (Object.keys(legacy).length) saveSettings(s);
  return s;
}

export function saveSettings(s) {
  // Pin the provider in use, so adding a second key later doesn't silently switch.
  const prefs = { ...s, provider: activeProvider(s) || s.provider }, keys = {};
  for (const k of SECRETS) { if (s[k]) keys[k] = s[k]; delete prefs[k]; }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefs));
  const [keep, drop] = s.rememberKeys ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
  keep.setItem(KEYS_KEY, JSON.stringify(keys));
  drop.removeItem(KEYS_KEY);
}

export function forgetKeys(s) {
  localStorage.removeItem(KEYS_KEY);
  sessionStorage.removeItem(KEYS_KEY);
  const out = { ...s };
  for (const k of SECRETS) out[k] = '';
  return out;
}

let dbp;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('paper-discovery', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('topics', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('topics', mode);
    const req = fn(t.objectStore('topics'));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
export const listTopics = async () =>
  ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const putTopic = t => tx('readwrite', s => s.put(t));
export const deleteTopicLocal = id => tx('readwrite', s => s.delete(id));

// ---- GitHub sync (contents API) ----
const b64enc = str => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const b64dec = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), c => c.charCodeAt(0)));

export const syncEnabled = s => !!(s.githubToken && s.syncRepo);

async function gh(s, path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${s.syncRepo}/contents/${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${s.githubToken}`, Accept: 'application/vnd.github+json', ...(opts.headers || {}) },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? {} : r.json();
}
const ref = s => `?ref=${encodeURIComponent(s.syncBranch)}`;

export async function pushTopic(s, topic) {
  const path = `reviews/${topic.id}.json`;
  const cur = await gh(s, path + ref(s));
  await gh(s, path, {
    method: 'PUT',
    body: JSON.stringify({ message: `Save review: ${topic.title}`.slice(0, 120), content: b64enc(JSON.stringify(topic, null, 1)), branch: s.syncBranch, ...(cur ? { sha: cur.sha } : {}) }),
  });
}
export async function deleteTopicRemote(s, id) {
  const path = `reviews/${id}.json`;
  const cur = await gh(s, path + ref(s));
  if (cur) await gh(s, path, { method: 'DELETE', body: JSON.stringify({ message: `Delete review ${id}`, sha: cur.sha, branch: s.syncBranch }) });
}
export async function pullTopics(s) {
  const list = await gh(s, 'reviews' + ref(s));
  if (!list) return [];
  const out = [];
  for (const f of list.filter(f => f.name.endsWith('.json'))) {
    const file = await gh(s, f.path + ref(s));
    if (file?.content) out.push(JSON.parse(b64dec(file.content)));
  }
  return out;
}
