// LLM clients (browser, user's own key): Google Gemini or OpenRouter.
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const OPENROUTER = 'https://openrouter.ai/api/v1';

export const PROVIDERS = {
  gemini: { label: 'Gemini', keyField: 'geminiKey', modelField: 'geminiModel', defaultModel: 'gemini-3.8-flash' },
  openrouter: { label: 'OpenRouter', keyField: 'openrouterKey', modelField: 'openrouterModel', defaultModel: 'google/gemma-4-31b-it:free' },
};

// Which provider to use: the only one with a key, or the user's choice when both have one. '' if none.
export function activeProvider(s) {
  const have = Object.keys(PROVIDERS).filter(p => s[PROVIDERS[p].keyField]);
  return have.includes(s.provider) ? s.provider : have[0] || '';
}
export function activeLLM(s) {
  const provider = activeProvider(s);
  if (!provider) return null;
  const p = PROVIDERS[provider];
  return { provider, label: p.label, key: s[p.keyField], model: s[p.modelField] || p.defaultModel };
}

const errorText = body => { try { const e = JSON.parse(body).error; return e?.message || body.slice(0, 300); } catch { return body.slice(0, 300); } };

// ---------- model lists: [{ id, note, free }] ----------
export async function listModels(provider, key) {
  if (provider === 'openrouter') {
    const r = await fetch(`${OPENROUTER}/models`); // public, no key needed
    if (!r.ok) throw new Error(`OpenRouter ${r.status}: ${errorText(await r.text())}`);
    const perM = x => `$${+(Number(x) * 1e6).toFixed(2)}`;
    return ((await r.json()).data || [])
      .filter(m => (m.architecture?.output_modalities || ['text']).includes('text') && (m.context_length || 0) >= 64000 && Number(m.pricing?.prompt) >= 0)
      .map(m => {
        const free = Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0;
        return { id: m.id, free, note: free ? 'free' : `${perM(m.pricing.prompt)} in / ${perM(m.pricing.completion)} out per 1M tokens` };
      })
      .sort((a, b) => b.free - a.free || a.id.localeCompare(b.id));
  }
  const r = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${errorText(await r.text())}`);
  return ((await r.json()).models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/tts|image|live|audio|transcribe|embedding/.test(m.name))
    .map(m => ({ id: m.name.replace('models/', ''), note: '', free: false }));
}

// Validates an OpenRouter key; returns its info (incl. free_model_daily_requests).
export async function checkOpenRouterKey(key) {
  const r = await fetch(`${OPENROUTER}/key`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`OpenRouter ${r.status}: ${errorText(await r.text())}`);
  return (await r.json()).data || {};
}

// ---------- generation ----------
const REQUEST = {
  gemini: ({ key, model, system, prompt }) => fetch(`${GEMINI}/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  }),
  openrouter: ({ key, model, system, prompt }) => fetch(`${OPENROUTER}/chat/completions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, 'X-Title': 'Paper Discovery' },
    body: JSON.stringify({
      model, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: `${system}\nRespond with a single valid JSON object and nothing else.` }, { role: 'user', content: prompt }],
    }),
  }),
};

// Returns { text, stop } or throws; OpenRouter can report upstream errors inside a 200 body.
const READ = {
  gemini: d => ({
    text: (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(''),
    stop: d.candidates?.[0]?.finishReason || d.promptFeedback?.blockReason || '',
  }),
  openrouter: d => {
    const c = d.choices?.[0];
    const err = d.error || c?.error;
    if (err) throw Object.assign(new Error(err.message || 'upstream error'), { status: Number(err.code) || 502 });
    return { text: c?.message?.content || '', stop: c?.finish_reason || '' };
  },
};

const MAX_WAIT = 120000; // a longer reset means a daily quota: waiting is pointless
function waitTime(r, body, attempt) {
  const gem = body.match(/"retryDelay":\s*"(\d+)(?:\.\d+)?s"/);
  if (gem) return (+gem[1] + 2) * 1000;
  const after = Number(r.headers.get('Retry-After'));
  if (after > 0) return (after + 1) * 1000;
  const reset = Number(r.headers.get('X-RateLimit-Reset')); // epoch ms
  if (reset > Date.now()) return reset - Date.now() + 1000;
  return 15000 * (attempt + 1);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function generateJSON({ llm, system, prompt, onWait }) {
  if (!llm) throw new Error('Add a Gemini or OpenRouter API key in Settings first.');
  const { provider, label, model } = llm;
  const fail = (status, message) => new Error(`${[label, status].filter(Boolean).join(" ")} (${model}): ${message}`);
  let badJSON = 0;
  for (let attempt = 0; ; attempt++) {
    const r = await REQUEST[provider]({ ...llm, system, prompt });
    const body = await r.text();
    let status = r.status, out, message;
    if (r.ok) {
      try { out = READ[provider](JSON.parse(body)); } catch (e) { status = e.status || 502; message = e.message; }
    } else message = errorText(body);

    if (!out) {
      const wait = waitTime(r, body, attempt);
      const daily = /per-day|per day|PerDay/i.test(body);
      if ((status === 429 || status >= 500) && attempt < 4 && !daily && wait <= MAX_WAIT) {
        onWait?.(Math.round(wait / 1000), status);
        await sleep(wait);
        continue;
      }
      throw fail(status, message + (daily ? ' Daily limit reached: try again tomorrow, or switch provider or model in Settings.' : ''));
    }
    if (/^(length|MAX_TOKENS)$/.test(out.stop)) throw fail('', 'the answer was cut off at the model\'s output limit. Pick a model with a larger output limit in Settings.');
    if (!out.text) throw fail('', `returned no text (${out.stop || 'unknown'}).`);
    try { return parseJSON(out.text); } catch (e) { if (badJSON++) throw fail('', `${e.message} Try another model in Settings.`); }
  }
}

export function parseJSON(text) {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) try { return JSON.parse(t.slice(a, b + 1)); } catch {}
  throw new Error('Could not parse the AI response as JSON.');
}
