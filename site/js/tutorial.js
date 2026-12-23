// Setup tutorial: walks the user through getting each key, with inline test & save.
import { t, lang } from './i18n.js';
import { listModels, checkOpenRouterKey } from './llm.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text || href.replace('https://', '')}</a>`;

const TXT = {
  en: {
    title: 'Setup tutorial', intro: 'This site needs one AI key (Gemini or OpenRouter) and works best with a free OpenAlex key. Each key is stored only in this browser and is sent only to the service it belongs to. On a shared computer, turn off “Remember keys” in Settings. Steps 1–2 take about 5 minutes; step 3 is optional.',
    sAI: 'AI key: choose one', sAIintro: 'You need only one of these. If you add both, pick which one to use in Settings.',
    orTitle: 'Option B: OpenRouter (many models, one key)', orSteps: [
      `Create an account at ${link('https://openrouter.ai')}. No credit card is needed for free models.`,
      `Open ${link('https://openrouter.ai/settings/keys')} and create an API key. <b>Set a credit limit</b> on it, so a leaked key can never spend more than that.`,
      'Copy the key (it starts with <code>sk-or-</code>; it is shown only once), paste it below, and click <b>Test &amp; save</b>.',
    ], orNote: 'Free models allow 50 requests a day (1,000 once you have bought $10 of credits); one review uses about 10. The site starts on a free model; pick another in Settings. Paid models are billed to your credits. Some free models may log or train on prompts, so avoid unpublished or confidential material.',
    orLeft: 'free requests left today',
    s1body: `You need a Google account to get a Gemini key. If you use Gmail you already have one. Otherwise create one at ${link('https://accounts.google.com/signup')}.`,
    s2: 'Option A: Gemini (free, needs a Google account)', s2steps: [
      `Open ${link('https://aistudio.google.com/apikey')} and sign in with your Google account.`,
      'Accept the Google AI Studio terms the first time.',
      'Click <b>Create API key</b>. If asked for a project, let it create a default one.',
      'Copy the key (it starts with <code>AIza</code>), paste it below, and click <b>Test &amp; save</b>.',
    ], s2note: 'The free tier needs no credit card. It has per-minute limits, so the site waits and retries when they are hit. Google may use free-tier prompts to improve its products, so avoid unpublished or confidential material. Not available in every country.',
    rTitle: 'Recommended: lock the key to this site (2 minutes)', rIntro: 'A restricted key only works for Gemini and only from this website, so a copied key is useless elsewhere.',
    rSteps: [
      `Open ${link('https://console.cloud.google.com/apis/credentials')} with the same Google account. Pick the project AI Studio created (top bar).`,
      'Under <b>API keys</b>, click the key you created.',
      '<b>Application restrictions</b> → <b>Websites</b> → <b>Add</b> → enter {origin} → Done.',
      '<b>API restrictions</b> → <b>Restrict key</b> → tick <b>Generative Language API</b> → OK.',
      'Click <b>Save</b>. Changes can take up to 5 minutes; then click <b>Test &amp; save</b> above again.',
    ],
    rNote: 'Browsers send only the site’s origin to Google, so enter the origin with /* exactly as shown, not the full page path. For local preview also add http://localhost:8000/*.',
    s3: 'OpenAlex API key (the paper database)', s3intro: 'Searching works without a key, but the keyless budget is about 100 searches a day shared by everyone on your network. A free key gives you your own, 10× larger budget.',
    s3a: 'Option A: get a key by email (easiest)', s3abody: 'Enter your email. OpenAlex emails you a link titled “Activate your OpenAlex API key”. The key is saved here now and starts working after you click that link.',
    s3b: 'Option B: through the website', s3bsteps: [
      `Create a free account at ${link('https://openalex.org/signup')} and verify your email.`,
      `Open ${link('https://openalex.org/settings/api-key')} and click <b>Copy</b>.`,
      'Paste it below and click <b>Test &amp; save</b>.',
    ],
    s4: 'Sync history to a private GitHub repo (optional)', s4intro: 'Reviews are always saved in this browser. Sync adds a copy in a GitHub repo, so they survive clearing the browser and appear on your other devices.',
    s4steps: [
      `Create a new <b>private</b> repo at ${link('https://github.com/new')}, e.g. <code>PaperDiscovery-data</code>. Tick “Add a README” so it is not empty.`,
      `Create a fine-grained token at ${link('https://github.com/settings/personal-access-tokens/new')}: Repository access → <b>Only select repositories</b> → your data repo; Permissions → Repository → <b>Contents: Read and write</b>. Pick an expiration you are comfortable with.`,
      'Copy the token (starts with <code>github_pat_</code>), fill in both fields below, and click <b>Test &amp; save</b>.',
    ],
    s5: 'Start your first review', s5body: 'Open <b>+ New topic</b>, describe your question, and add one or two DOIs of papers you already know are on target.',
    test: 'Test & save', email: 'Your email', sendKey: 'Email me a key', done: 'Done, start a topic', skip: 'Optional',
    ok: '✓ Works and saved', keySent: '✓ Key saved. Check your inbox and click the activation link; until then searches run without a key.',
    notActivated: 'Saved, but not active yet: click the link in the email from OpenAlex, then test again.',
    badKey: 'This key was rejected. Check you copied all of it.', invalidEmail: 'OpenAlex could not use this address. Check it, or use option B.',
    exists: 'OpenAlex already issued a key to an assistant for this account. Use option B to copy your own key.',
    pending: 'A key for this address is waiting for activation: click the link in the email OpenAlex sent you.',
    tooMany: 'Too many requests today. Use option B, or click the latest email you received.',
    repoFail: 'Could not access this repo with this token. Check the repo name and the token’s repository access.',
    configured: 'configured',
  },
  'zh-TW': {
    title: '設定教學', intro: '這個網站需要一把 AI 金鑰（Gemini 或 OpenRouter），並建議加上免費的 OpenAlex 金鑰。金鑰只存在這個瀏覽器，且只會傳給對應的服務。共用電腦請在「設定」中關閉「記住金鑰」。步驟 1–2 約 5 分鐘，步驟 3 可略過。',
    sAI: 'AI 金鑰：擇一即可', sAIintro: '以下只需要一把。兩把都填時，可在「設定」中選擇使用哪一個。',
    orTitle: '方法 B：OpenRouter（一把金鑰，多種模型）', orSteps: [
      `到 ${link('https://openrouter.ai')} 註冊帳號。使用免費模型不需信用卡。`,
      `打開 ${link('https://openrouter.ai/settings/keys')} 建立 API 金鑰，並<b>設定額度上限（credit limit）</b>，即使金鑰外洩也不會超支。`,
      '複製金鑰（開頭是 <code>sk-or-</code>，只會顯示一次），貼到下方並點 <b>測試並儲存</b>。',
    ], orNote: '免費模型每天 50 次請求（累計購買 $10 額度後為 1,000 次），一份綜述約用 10 次。網站預設使用免費模型，可在「設定」中更換。付費模型會從你的額度扣款。部分免費模型可能記錄或用提示內容訓練，請避免輸入未發表或機密資料。',
    orLeft: '次免費請求（今日剩餘）',
    s1body: `取得 Gemini 金鑰需要 Google 帳號。有 Gmail 就已經有了；沒有的話到 ${link('https://accounts.google.com/signup')} 建立。`,
    s2: '方法 A：Gemini（免費，需 Google 帳號）', s2steps: [
      `打開 ${link('https://aistudio.google.com/apikey')}，用 Google 帳號登入。`,
      '第一次使用時同意 Google AI Studio 條款。',
      '點 <b>Create API key</b>。若要求選擇專案，讓它建立預設專案即可。',
      '複製金鑰（開頭是 <code>AIza</code>），貼到下方並點 <b>測試並儲存</b>。',
    ], s2note: '免費方案不需信用卡，但有每分鐘次數限制，遇到時網站會自動等待重試。Google 可能用免費方案的內容改進產品，請避免輸入未發表或機密資料。部分國家無法使用。',
    rTitle: '建議：把金鑰鎖定在此網站（2 分鐘）', rIntro: '限制後金鑰只能用於 Gemini，且只能從這個網站使用，即使被複製也無法在別處使用。',
    rSteps: [
      `用同一個 Google 帳號打開 ${link('https://console.cloud.google.com/apis/credentials')}，在上方選擇 AI Studio 建立的專案。`,
      '在 <b>API keys</b> 下點你建立的金鑰。',
      '<b>Application restrictions</b> → <b>Websites</b> → <b>Add</b> → 輸入 {origin} → Done。',
      '<b>API restrictions</b> → <b>Restrict key</b> → 勾選 <b>Generative Language API</b> → OK。',
      '點 <b>Save</b>。最多需 5 分鐘生效，之後再點上方的 <b>測試並儲存</b>。',
    ],
    rNote: '瀏覽器只會把網站來源（origin）傳給 Google，所以請照上面輸入「origin/*」，不要填完整頁面路徑。本機預覽請另外加入 http://localhost:8000/*。',
    s3: 'OpenAlex API 金鑰（論文資料庫）', s3intro: '沒有金鑰也能搜尋，但免金鑰額度每天約 100 次搜尋，且與同網路的所有人共用。免費金鑰給你獨立、大 10 倍的額度。',
    s3a: '方法 A：用 email 取得（最簡單）', s3abody: '輸入你的 email。OpenAlex 會寄一封標題為「Activate your OpenAlex API key」的信。金鑰會先存在這裡，點信中連結後即生效。',
    s3b: '方法 B：透過網站', s3bsteps: [
      `到 ${link('https://openalex.org/signup')} 免費註冊並驗證 email。`,
      `打開 ${link('https://openalex.org/settings/api-key')}，點 <b>Copy</b>。`,
      '貼到下方並點 <b>測試並儲存</b>。',
    ],
    s4: '把紀錄同步到私人 GitHub repo（選填）', s4intro: '綜述一定會存在這個瀏覽器。同步會在 GitHub repo 多存一份，清除瀏覽器資料後仍在，也能在其他裝置看到。',
    s4steps: [
      `到 ${link('https://github.com/new')} 建立一個<b>私人</b> repo，例如 <code>PaperDiscovery-data</code>。勾選「Add a README」讓它不是空的。`,
      `到 ${link('https://github.com/settings/personal-access-tokens/new')} 建立 fine-grained token：Repository access → <b>Only select repositories</b> → 選你的資料 repo；Permissions → Repository → <b>Contents: Read and write</b>。到期時間自選。`,
      '複製 token（開頭是 <code>github_pat_</code>），填好下方兩欄並點 <b>測試並儲存</b>。',
    ],
    s5: '開始第一份綜述', s5body: '點 <b>+ 新課題</b>，描述你的問題，並附上一兩篇你確定切題論文的 DOI。',
    test: '測試並儲存', email: '你的 email', sendKey: '寄金鑰給我', done: '完成，開始新課題', skip: '選填',
    ok: '✓ 可以使用，已儲存', keySent: '✓ 金鑰已儲存。請到信箱點啟用連結；啟用前搜尋會以免金鑰模式進行。',
    notActivated: '已儲存但尚未啟用：請點 OpenAlex 來信中的連結，再測試一次。',
    badKey: '金鑰被拒絕，請確認完整複製。', invalidEmail: 'OpenAlex 無法使用這個地址，請檢查或改用方法 B。',
    exists: 'OpenAlex 已為此帳號發過一把助理金鑰。請用方法 B 複製你自己的金鑰。',
    pending: '此地址已有一把待啟用的金鑰：請點 OpenAlex 寄給你的信中連結。',
    tooMany: '今天請求次數過多。請改用方法 B，或點你收到的最新一封信。',
    repoFail: '無法用此 token 存取這個 repo，請檢查 repo 名稱與 token 的 repository 權限。',
    configured: '已設定',
  },
};
const T = k => (TXT[lang()] || TXT.en)[k] ?? TXT.en[k];
const steps = arr => `<ol class="steps">${arr.map(s => `<li>${s}</li>`).join('')}</ol>`;
const done = ok => ok ? `<span class="badge ev-strong">✓ ${T('configured')}</span>` : '';

export function tutorialView(s) {
  return `<section class="card tutorial">
    <h2>📖 ${T('title')}</h2><p class="lead">${T('intro')}</p>
    <div class="tstep"><h3><span class="num">1</span> ${T('sAI')}</h3><p>${T('sAIintro')}</p>
      <h4>${T('s2')} ${done(!!s.geminiKey)}</h4><p>${T('s1body')}</p>${steps(T('s2steps'))}
      <div class="row form"><label>${t('sGemini')}<input id="tut-gk" type="password" autocomplete="off" value="${esc(s.geminiKey)}" placeholder="AIza…"></label>
      <button class="primary" data-act="tut-gemini">${T('test')}</button></div><div id="tut-gk-msg" class="msg"></div>
      <p class="muted small">${T('s2note')}</p>
      <details class="restrict"><summary><b>🔒 ${T('rTitle')}</b></summary><p>${T('rIntro')}</p>${steps(T('rSteps').map(x => x.replace('{origin}', `<code>${esc(location.origin)}/*</code>`)))}<p class="muted small">${T('rNote')}</p></details>
      <h4>${T('orTitle')} ${done(!!s.openrouterKey)}</h4>${steps(T('orSteps'))}
      <div class="row form"><label>${t('sOpenRouter')}<input id="tut-ork" type="password" autocomplete="off" value="${esc(s.openrouterKey)}" placeholder="sk-or-…"></label>
      <button class="primary" data-act="tut-openrouter">${T('test')}</button></div><div id="tut-ork-msg" class="msg"></div>
      <p class="muted small">${T('orNote')}</p></div>
    <div class="tstep"><h3><span class="num">2</span> ${T('s3')} ${done(!!s.openalexKey)}</h3><p>${T('s3intro')}</p>
      <h4>${T('s3a')}</h4><p>${T('s3abody')}</p>
      <div class="row form"><label>${T('email')}<input id="tut-email" type="email" autocomplete="email"></label>
      <button data-act="tut-oa-email">${T('sendKey')}</button></div><div id="tut-email-msg" class="msg"></div>
      <h4>${T('s3b')}</h4>${steps(T('s3bsteps'))}
      <div class="row form"><label>${t('sOA')}<input id="tut-oa" type="password" autocomplete="off" value="${esc(s.openalexKey)}"></label>
      <button class="primary" data-act="tut-oa">${T('test')}</button></div><div id="tut-oa-msg" class="msg"></div></div>
    <div class="tstep"><h3><span class="num">3</span> ${T('s4')} ${done(!!(s.githubToken && s.syncRepo))}</h3><p>${T('s4intro')}</p>${steps(T('s4steps'))}
      <div class="row form"><label>${t('sRepo')}<input id="tut-repo" value="${esc(s.syncRepo)}" placeholder="owner/PaperDiscovery-data"></label>
      <label>${t('sGH')}<input id="tut-gh" type="password" autocomplete="off" value="${esc(s.githubToken)}" placeholder="github_pat_…"></label>
      <button class="primary" data-act="tut-gh">${T('test')}</button></div><div id="tut-gh-msg" class="msg"></div></div>
    <div class="tstep"><h3><span class="num">4</span> ${T('s5')}</h3><p>${T('s5body')}</p>
      <button class="primary" data-act="tut-done">${T('done')}</button></div>
  </section>`;
}

const msg = (id, text, ok) => { const el = document.getElementById(id); el.textContent = text; el.className = `msg ${ok ? 'ok' : 'error'}`; };

// Each handler returns a partial settings object to merge, or null.
export const handlers = {
  async 'tut-gemini'() {
    const key = document.getElementById('tut-gk').value.trim();
    if (!key) return null;
    try { const ms = await listModels('gemini', key); msg('tut-gk-msg', `${T('ok')} (${ms.length} models)`, true); return { geminiKey: key }; }
    catch (e) { msg('tut-gk-msg', `${T('badKey')} ${e.message}`, false); return null; }
  },
  async 'tut-openrouter'() {
    const key = document.getElementById('tut-ork').value.trim();
    if (!key) return null;
    try {
      const left = (await checkOpenRouterKey(key)).free_model_daily_requests?.remaining;
      msg('tut-ork-msg', T('ok') + (left === undefined ? '' : ` · ${left} ${T('orLeft')}`), true);
      return { openrouterKey: key };
    } catch (e) { msg('tut-ork-msg', `${T('badKey')} ${e.message}`, false); return null; }
  },
  async 'tut-oa'() {
    const key = document.getElementById('tut-oa').value.trim();
    if (!key) return null;
    const r = await fetch('https://api.openalex.org/works?per_page=1&select=id', { headers: { Authorization: `Bearer ${key}` } });
    if (r.ok) { msg('tut-oa-msg', T('ok'), true); return { openalexKey: key }; }
    const body = await r.text();
    if (/key_not_activated/.test(body)) { msg('tut-oa-msg', T('notActivated'), false); return { openalexKey: key }; }
    msg('tut-oa-msg', `${T('badKey')} (${r.status})`, false); return null;
  },
  async 'tut-oa-email'() {
    const email = document.getElementById('tut-email').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { msg('tut-email-msg', T('invalidEmail'), false); return null; }
    const r = await fetch('https://api.openalex.org/api-keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ email, agent: 'PaperDiscovery website' }),
    });
    const body = await r.text();
    let d = {}; try { d = JSON.parse(body); } catch {}
    if (r.status === 201 && d.api_key) { document.getElementById('tut-oa').value = d.api_key; msg('tut-email-msg', T('keySent'), true); return { openalexKey: d.api_key }; }
    const code = body.match(/agent_key_exists|activation_pending/)?.[0];
    msg('tut-email-msg', code === 'agent_key_exists' ? T('exists') : code === 'activation_pending' ? T('pending') : r.status === 429 ? T('tooMany') : r.status === 400 ? T('invalidEmail') : `OpenAlex ${r.status}: ${body.slice(0, 200)}`, false);
    return null;
  },
  async 'tut-gh'() {
    const repo = document.getElementById('tut-repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    const token = document.getElementById('tut-gh').value.trim();
    if (!repo || !token) return null;
    const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
    if (!r.ok) { msg('tut-gh-msg', `${T('repoFail')} (${r.status})`, false); return null; }
    const d = await r.json();
    msg('tut-gh-msg', `${T('ok')} · ${d.full_name} (${d.private ? 'private' : 'public'})`, true);
    return { syncRepo: d.full_name, githubToken: token, syncBranch: d.default_branch || 'main' };
  },
};
