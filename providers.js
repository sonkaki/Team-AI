// providers.js — gọi API của Gemini, Groq, OpenRouter trực tiếp từ trình duyệt.
(() => {
'use strict';
// Không có máy chủ trung gian: key chỉ đi từ trình duyệt tới đúng nhà cung cấp.

const PROVIDERS = {
  gemini: { name: 'Gemini', keyUrl: 'https://aistudio.google.com/apikey' },
  groq: { name: 'Groq', keyUrl: 'https://console.groq.com/keys' },
  openrouter: { name: 'OpenRouter', keyUrl: 'https://openrouter.ai/settings/keys' },
  demo: { name: 'Chạy thử' },
};

class ApiError extends Error {
  constructor(message, { status = 0, retryAfter = 0, kind = 'other' } = {}) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter; // giây
    this.kind = kind; // 'rate' | 'auth' | 'network' | 'other'
  }
}

function stripThinking(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s*<think>[\s\S]*$/i, '') // thẻ think không đóng
    .trim();
}

async function doFetch(url, opts, signal) {
  let res;
  try {
    res = await fetch(url, { ...opts, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Không kết nối được (mạng hoặc nhà cung cấp chặn gọi từ trình duyệt).', { kind: 'network' });
  }
  if (!res.ok) {
    let detail = '';
    try {
      const j = await res.json();
      detail = (j.error && (j.error.message || j.error)) || j.message || JSON.stringify(j);
    } catch { try { detail = await res.text(); } catch { /* bỏ qua */ } }
    const ra = parseFloat(res.headers.get('retry-after') || '0') || 0;
    let kind = 'other';
    if (res.status === 429) kind = 'rate';
    else if (res.status === 401 || res.status === 403) kind = 'auth';
    else if (res.status === 400 && /api[_ ]key/i.test(String(detail))) kind = 'auth';
    throw new ApiError(`${res.status}: ${String(detail).slice(0, 300)}`, { status: res.status, retryAfter: ra, kind });
  }
  return res.json();
}

// ---------- Gemini (API gốc generateContent, cho phép gọi từ trình duyệt) ----------
async function geminiChat({ key, model, system, user, json, temperature, signal, inline }) {
  const m = model.replace(/^models\//, '');
  const inParts = [{ text: user }];
  if (inline) inParts.unshift({ inlineData: { mimeType: inline.mimeType, data: inline.data } });
  const body = {
    contents: [{ role: 'user', parts: inParts }],
    generationConfig: { temperature },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (json) body.generationConfig.responseMimeType = 'application/json';
  const data = await doFetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) },
    signal,
  );
  const cand = data.candidates && data.candidates[0];
  if (!cand) {
    const why = data.promptFeedback && data.promptFeedback.blockReason;
    throw new ApiError('Gemini không trả lời' + (why ? ` (bị chặn: ${why})` : '.'));
  }
  const parts = (cand.content && cand.content.parts) || [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
  if (!text) throw new ApiError(`Gemini trả về rỗng (${cand.finishReason || 'không rõ lý do'}).`);
  return text;
}

async function geminiModels(key, signal) {
  const data = await doFetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
    headers: { 'x-goog-api-key': key },
  }, signal);
  return (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => /^gemini|^gemma/i.test(id) && !/embedding|tts|image|audio|live|robotics|computer-use|veo|imagen/i.test(id));
}

// ---------- Kiểu OpenAI (Groq, OpenRouter) ----------
async function openaiStyleChat(url, headers, { model, system, user, json, temperature, signal }) {
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: user });
  const body = { model, messages, temperature };
  if (json) body.response_format = { type: 'json_object' };
  let data;
  try {
    data = await doFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }, signal);
  } catch (e) {
    // Một số mô hình không nhận response_format: thử lại không có nó.
    if (json && e.status === 400 && !/api[_ ]key/i.test(e.message)) {
      delete body.response_format;
      data = await doFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }, signal);
    } else throw e;
  }
  if (data.error) throw new ApiError(String(data.error.message || data.error), { status: data.error.code || 0, kind: data.error.code === 429 ? 'rate' : 'other' });
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  const text = stripThinking(msg && msg.content);
  if (!text) throw new ApiError('Mô hình trả về rỗng.');
  return text;
}

function groqChat(o) {
  return openaiStyleChat('https://api.groq.com/openai/v1/chat/completions', { Authorization: `Bearer ${o.key}` }, o);
}
async function groqModels(key, signal) {
  const data = await doFetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${key}` } }, signal);
  return (data.data || [])
    .filter((m) => m.active !== false)
    .map((m) => m.id)
    .filter((id) => !/whisper|tts|guard|playai|orpheus|distil|safeguard/i.test(id));
}

function openrouterChat(o) {
  return openaiStyleChat('https://openrouter.ai/api/v1/chat/completions', {
    Authorization: `Bearer ${o.key}`,
    'HTTP-Referer': location.origin.startsWith('http') ? location.origin : 'https://localhost',
    'X-Title': 'Doi AI Group Chat',
  }, o);
}
async function openrouterModels(key, signal) {
  // Kiểm tra key trước (danh sách mô hình là công khai, không chứng minh key đúng).
  try {
    await doFetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` } }, signal);
  } catch (e) {
    if (e.status !== 404) throw e;
    await doFetch('https://openrouter.ai/api/v1/auth/key', { headers: { Authorization: `Bearer ${key}` } }, signal);
  }
  const data = await doFetch('https://openrouter.ai/api/v1/models', {}, signal);
  return (data.data || []).map((m) => m.id).filter((id) => id.endsWith(':free'));
}

// ---------- Chạy thử (không cần key) ----------
async function demoChat({ system, user, json, signal }) {
  await new Promise((r, j) => {
    const t = setTimeout(r, 500 + Math.random() * 500);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); j(new DOMException('Aborted', 'AbortError')); });
  });
  if (json) {
    const ids = [...user.matchAll(/^- id: (\S+)/gm)].map((m) => m[1]);
    if (/LẦN XEM XÉT/.test(user)) {
      return JSON.stringify({ xong: true, nhan_xet: 'Các phần đã đủ, mình tổng hợp kết quả.', phan_cong: [] });
    }
    return JSON.stringify({
      nhan_xet: 'Đây là chế độ chạy thử. Mình chia việc cho cả đội.',
      phan_cong: ids.map((id) => ({ thanh_vien: id, viec: `Phần việc thử nghiệm cho ${id}.` })),
    });
  }
  if (/KẾT QUẢ CUỐI/.test(user)) {
    return '## Kết quả (chạy thử)\n\n- Đây là câu trả lời mẫu, không gọi AI thật.\n\n| Hạng mục | Giá trị |\n|---|---|\n| Lưu lượng | 100 m³/ngày |\n| Thời gian lưu | 6 giờ |';
  }
  const role = (system.match(/Bạn là ([^.\n]+)/) || [])[1] || 'thành viên';
  return `(${role}) Mình đã làm xong phần việc được giao. **Đây là nội dung chạy thử.**\n\n- Ý 1\n- Ý 2`;
}

async function callModel({ provider, model, keys, system, user, json = false, temperature = 0.4, signal, inline }) {
  const key = keys[provider];
  if (provider !== 'demo' && !key) throw new ApiError(`Chưa nhập key ${PROVIDERS[provider].name}.`, { kind: 'auth' });
  if (inline && provider !== 'gemini') throw new ApiError('Chỉ Gemini đọc được PDF và ảnh.');
  const o = { key, model, system, user, json, temperature, signal, inline };
  switch (provider) {
    case 'gemini': return geminiChat(o);
    case 'groq': return groqChat(o);
    case 'openrouter': return openrouterChat(o);
    case 'demo': return demoChat(o);
    default: throw new ApiError('Nhà cung cấp không hợp lệ: ' + provider);
  }
}

async function listModels(provider, key, signal) {
  switch (provider) {
    case 'gemini': return geminiModels(key, signal);
    case 'groq': return groqModels(key, signal);
    case 'openrouter': return openrouterModels(key, signal);
    case 'demo': return ['demo'];
    default: return [];
  }
}

// Lấy JSON từ câu trả lời (mô hình đôi khi bọc trong ```json ... ```).
function parseJsonLoose(text) {
  const t = String(text).trim();
  try { return JSON.parse(t); } catch { /* thử tiếp */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* thử tiếp */ } }
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* bỏ */ } }
  return null;
}

window.AI = { PROVIDERS, ApiError, callModel, listModels, parseJsonLoose, stripThinking };
})();
