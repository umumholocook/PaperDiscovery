// Gemini API client (browser, user's own key).
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export async function listModels(key) {
  const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  return (d.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name))
    .map(m => m.name.replace('models/', ''));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function generateJSON({ key, model, system, prompt, onWait }) {
  if (!key) throw new Error('Add your Gemini API key in Settings first.');
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
  };
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${BASE}/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body),
    });
    if ((r.status === 429 || r.status >= 500) && attempt < 4) {
      let wait = 15000 * (attempt + 1);
      try { const m = (await r.clone().text()).match(/"retryDelay":\s*"(\d+)s"/); if (m) wait = (+m[1] + 2) * 1000; } catch {}
      onWait?.(Math.round(wait / 1000), r.status);
      await sleep(wait);
      continue;
    }
    if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const d = await r.json();
    const text = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    if (!text) throw new Error(`Gemini returned no text (${d.candidates?.[0]?.finishReason || d.promptFeedback?.blockReason || 'unknown'}).`);
    return parseJSON(text);
  }
}

export function parseJSON(text) {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('Could not parse AI response as JSON.');
}
