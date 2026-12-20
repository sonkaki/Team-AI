// app.js — giao diện group chat và cách trưởng nhóm điều phối đội.
(() => {
'use strict';

const { callModel, listModels, parseJsonLoose, PROVIDERS } = window.AI;
const { DEFAULT_LEADER, DEFAULT_MEMBERS, MEMBER_COLORS, pickLeaderModel, buildMemberPool } = window.TEAM;

// ================= Lưu trữ =================
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem(k); },
};
const K_SETTINGS = 'doiai.settings';
const K_CONVS = 'doiai.convs';
const K_CUR = 'doiai.current';
const K_KEYS = 'doiai.keys';

function clone(o) { return JSON.parse(JSON.stringify(o)); }

function defaultSettings() {
  return {
    leader: clone(DEFAULT_LEADER),
    members: clone(DEFAULT_MEMBERS),
    maxRounds: 2,
    mode: 'kyluong', // 'kyluong' = có vòng xem xét, 'nhanh' = bỏ vòng xem xét
    temperature: 0.4,
    demo: false,
    rememberKeys: true,
    pool: [], // mô hình dự phòng
  };
}

let settings = Object.assign(defaultSettings(), LS.get(K_SETTINGS, {}));
function saveSettings() { LS.set(K_SETTINGS, settings); }

function loadKeys() {
  const raw = localStorage.getItem(K_KEYS) || sessionStorage.getItem(K_KEYS);
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}
let keys = loadKeys();
function saveKeys() {
  localStorage.removeItem(K_KEYS);
  sessionStorage.removeItem(K_KEYS);
  const store = settings.rememberKeys ? localStorage : sessionStorage;
  store.setItem(K_KEYS, JSON.stringify(keys));
}

let convs = LS.get(K_CONVS, []);
let currentId = LS.get(K_CUR, null);
function saveConvs() {
  try { LS.set(K_CONVS, convs); } catch (e) {
    toast('Bộ nhớ trình duyệt đã đầy. Hãy xoá bớt cuộc trò chuyện cũ.');
  }
  LS.set(K_CUR, currentId);
}
function newConv() {
  const c = { id: 'c' + Date.now().toString(36), title: 'Việc mới', created: Date.now(), messages: [] };
  convs.unshift(c);
  currentId = c.id;
  saveConvs();
  return c;
}
function currentConv() {
  let c = convs.find((x) => x.id === currentId);
  if (!c) c = convs[0] || newConv();
  currentId = c.id;
  return c;
}

// ================= Tiện ích giao diện =================
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
function escapeHtml(t) {
  return String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// Hiển thị Markdown; nếu thiếu thư viện thì hiện chữ thường, không làm trống khung chat.
function md(text) {
  try {
    if (window.marked && window.DOMPurify) {
      const html = window.marked.parse(String(text || ''), { gfm: true, breaks: true });
      return window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
    }
  } catch (e) { console.error(e); }
  return '<p style="white-space:pre-wrap">' + escapeHtml(text) + '</p>';
}
function missingFiles() {
  const miss = [];
  if (!window.marked) miss.push('marked.min.js');
  if (!window.DOMPurify) miss.push('purify.min.js');
  if (!window.AI) miss.push('providers.js');
  if (!window.TEAM) miss.push('team.js');
  if (!window.readXlsxFile) miss.push('read-excel-file.min.js');
  if (!window.mammoth) miss.push('mammoth.browser.min.js');
  return miss;
}
function toast(msg, ms = 4000) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function initials(name) {
  const w = String(name).trim().split(/\s+/);
  return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
}
function timeStr(t) {
  return new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}
function download(name, text, type = 'text/markdown') {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Đã chép.'); } catch { toast('Không chép được, hãy bôi đen để chép.'); }
}

// ================= Hiển thị chat =================
function speakerInfo(m) {
  if (m.who === 'user') return { name: 'Mem', color: '#202124', sub: '' };
  if (m.who === 'system') return { name: 'Hệ thống', color: '#9aa0a6', sub: '' };
  const p = m.who === settings.leader.id ? settings.leader : settings.members.find((x) => x.id === m.who);
  return { name: m.name || (p && p.name) || m.who, color: (p && p.color) || '#5f6368', sub: m.model || '' };
}

function renderMessage(m) {
  const info = speakerInfo(m);
  const cls = ['msg', 'msg-' + m.kind];
  const body = el('div', { class: 'body' });
  body.innerHTML = md(m.text);
  const head = el('div', { class: 'head' },
    el('b', { style: `color:${info.color}` }, info.name),
    info.sub ? el('span', { class: 'sub' }, ' · ' + info.sub) : null,
    el('span', { class: 'sub' }, ' · ' + timeStr(m.time)));
  const tools = m.kind === 'final' || m.kind === 'member' || m.kind === 'leader'
    ? el('div', { class: 'tools' },
      el('button', { class: 'linkbtn', onclick: () => copyText(m.text) }, 'Chép'),
      m.kind === 'final' ? el('button', { class: 'linkbtn', onclick: () => download('ket-qua.md', m.text) }, 'Tải .md') : null)
    : null;
  if (m.kind === 'final') head.prepend(el('span', { class: 'badge' }, 'KẾT QUẢ'));
  if (m.files && m.files.length) {
    body.append(el('div', { class: 'files' }, m.files.map((f) => el('span', { class: 'chip' }, '📎 ' + f.name + (f.chars ? ` (${f.chars.toLocaleString('vi-VN')} ký tự)` : '')))));
  }
  const avatar = m.kind === 'user' || m.kind === 'system' ? null
    : el('div', { class: 'avatar', style: `background:${info.color}` }, initials(info.name));
  return el('div', { class: cls.join(' ') }, avatar, el('div', { class: 'bubble' }, head, body, tools));
}

function renderChat() {
  const c = currentConv();
  const box = $('#chat');
  box.innerHTML = '';
  if (!c.messages.length) {
    box.append(el('div', { class: 'empty' },
      el('h2', {}, 'Đội AI sẵn sàng'),
      el('p', {}, 'Gõ việc cần làm. Trưởng nhóm sẽ chia việc, các thành viên bàn trong nhóm, rồi trả kết quả cuối.'),
      el('p', { class: 'sub' }, 'Ví dụ: Tính bể aerotank cho trạm XLNT sinh hoạt 50 m³/ngày, đầu ra QCVN 14:2025 cột B, kèm dự toán sơ bộ.'),
      !hasAnyKey() && !settings.demo ? el('button', { class: 'btn primary', onclick: () => openSettings('keys') }, 'Nhập key để bắt đầu') : null));
  }
  for (const m of c.messages) box.append(renderMessage(m));
  const last = c.messages[c.messages.length - 1];
  if (!busy && last && last.kind === 'user') {
    box.append(el('div', { class: 'resend' }, 'Đội chưa trả lời việc này. ',
      el('button', { class: 'btn primary', onclick: () => runTeam(last.text, c.messages.length - 1) }, 'Gửi lại cho đội')));
  }
  if (busy) box.append(el('div', { class: 'typing', id: 'typing' }, busyText || 'Đang làm việc…'));
  box.scrollTop = box.scrollHeight;
  $('#convTitle').textContent = c.title;
}

function pushMessage(m) {
  const c = currentConv();
  m.time = Date.now();
  c.messages.push(m);
  saveConvs();
  renderChat();
}

function renderConvList() {
  const ul = $('#convList');
  ul.innerHTML = '';
  for (const c of convs) {
    ul.append(el('li', { class: c.id === currentId ? 'active' : '' },
      el('button', { class: 'conv', onclick: () => { if (busy) return toast('Đội đang làm việc.'); currentId = c.id; saveConvs(); renderChat(); closeDrawer(); } }, c.title),
      el('button', {
        class: 'icon', title: 'Xoá', onclick: () => {
          if (busy) return toast('Đội đang làm việc.');
          if (!confirm(`Xoá cuộc trò chuyện "${c.title}"?`)) return;
          convs = convs.filter((x) => x.id !== c.id);
          if (currentId === c.id) currentId = convs[0] ? convs[0].id : null;
          saveConvs(); renderConvList(); renderChat();
        },
      }, '✕')));
  }
}

// ================= Điều phối đội =================
let busy = false;
let busyText = '';
let abortCtl = null;
let downModels = new Set(); // mô hình lỗi key, hết lượt dài, không tồn tại: bỏ qua trong lượt này
let noted = new Set();

function hasAnyKey() { return ['gemini', 'groq', 'openrouter'].some((p) => keys[p]); }
function setBusy(on, text = '') {
  busy = on;
  busyText = text;
  $('#send').hidden = on;
  $('#stop').hidden = !on;
  const t = $('#typing');
  if (t) t.textContent = text || 'Đang làm việc…';
  else if (on) renderChat();
  if (!on) renderChat();
}

function cut(text, n) { text = String(text || ''); return text.length > n ? text.slice(0, n) + '\n…(đã rút gọn)' : text; }

// Lịch sử các lượt trước: chỉ lấy yêu cầu và kết quả cuối để đỡ tốn lượt.
function historyText(conv, beforeIndex, budget) {
  const parts = [];
  let used = 0;
  const msgs = conv.messages.slice(0, beforeIndex).filter((m) => m.kind === 'user' || m.kind === 'final');
  for (let i = msgs.length - 1; i >= 0 && used < budget; i--) {
    const m = msgs[i];
    const t = `${m.kind === 'user' ? 'Mem yêu cầu' : 'Kết quả đội đã trả'}: ${cut(m.text, 4000)}`;
    used += t.length;
    parts.unshift(t);
  }
  return parts.length ? 'LỊCH SỬ TRƯỚC ĐÓ:\n' + parts.join('\n\n') + '\n\n' : '';
}

// Biên bản lượt hiện tại (các tin của đội), lấy từ mới về cũ cho vừa ngân sách ký tự.
function transcriptText(conv, fromIndex, budget, perMsg) {
  const msgs = conv.messages.slice(fromIndex).filter((m) => m.kind === 'leader' || m.kind === 'member');
  const out = [];
  let used = 0;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const info = speakerInfo(msgs[i]);
    const t = `[${info.name}]: ${cut(msgs[i].text, perMsg)}`;
    if (used + t.length > budget && out.length) break;
    used += t.length;
    out.unshift(t);
  }
  return out.join('\n\n');
}

function rosterText(members) {
  return members.map((m) => `- id: ${m.id}\n  tên: ${m.name}\n  thế mạnh: ${m.role.split('.').slice(0, 2).join('.')}`).join('\n');
}

const sleep = (ms, signal) => new Promise((r, j) => {
  const t = setTimeout(r, ms);
  if (signal) signal.addEventListener('abort', () => { clearTimeout(t); j(new DOMException('Aborted', 'AbortError')); });
});

// Gọi mô hình của một người; nếu hết lượt hay lỗi mạng thì đợi hoặc chuyển mô hình dự phòng.
async function callPerson(person, system, user, { json = false, signal }) {
  const demo = settings.demo;
  const first = demo ? { provider: 'demo', model: 'demo' } : { provider: person.provider, model: person.model };
  const tries = [first];
  if (!demo) {
    for (const p of [...(settings.pool || []), pickFallbackLeader()]) {
      if (!p || !keys[p.provider]) continue;
      if (!tries.some((t) => t.provider === p.provider && t.model === p.model)) tries.push(p);
    }
  }
  let lastErr = null;
  const keyOf = (t) => t.provider + '|' + t.model;
  for (let i = 0; i < tries.length && i < 5; i++) {
    const t = tries[i];
    if (!t.model) continue;
    if (downModels.has(keyOf(t))) { lastErr = lastErr || new Error(`${t.model} đang tạm ngưng trong lượt này`); continue; }
    if (t.provider !== 'demo' && !keys[t.provider]) { lastErr = new Error(`Chưa có key ${PROVIDERS[t.provider].name}`); continue; }
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const text = await callModel({ provider: t.provider, model: t.model, keys, system, user, json, temperature: settings.temperature, signal });
        if (t !== first && !noted.has(person.id + keyOf(t))) {
          noted.add(person.id + keyOf(t));
          pushMessage({ who: 'system', kind: 'system', text: `${person.name} chuyển sang **${t.model}** vì ${first.model || 'mô hình chính'} lỗi: ${lastErr ? lastErr.message : ''}` });
        }
        return { text, used: t };
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        lastErr = e;
        if (e.kind === 'auth' || (e.kind === 'rate' && (e.retryAfter > 25 || attempt > 0)) || e.status === 404) downModels.add(keyOf(t));
        if (e.kind === 'rate' && attempt === 0 && !(e.retryAfter > 25)) {
          const wait = Math.min(Math.max(e.retryAfter || 8, 3), 25);
          busyText = `${person.name}: hết lượt tạm thời, đợi ${Math.round(wait)} giây…`;
          setBusy(true, busyText);
          await sleep(wait * 1000, signal);
          continue;
        }
        break;
      }
    }
  }
  throw lastErr || new Error('Không gọi được mô hình nào.');
}

function pickFallbackLeader() {
  const l = settings.leader;
  return l.model ? { provider: l.provider, model: l.model } : null;
}

function normalizeAssignments(plan, members) {
  const list = (plan && Array.isArray(plan.phan_cong)) ? plan.phan_cong : [];
  const out = [];
  for (const a of list) {
    const key = String(a.thanh_vien || a.id || '').trim().toLowerCase();
    const m = members.find((x) => x.id === key || x.name.toLowerCase() === key || key.includes(x.id));
    if (m && a.viec && !out.some((o) => o.member.id === m.id)) out.push({ member: m, task: String(a.viec) });
  }
  return out;
}

function planMessage(note, assigns) {
  const lines = assigns.map((a) => `- **${a.member.name}**: ${a.task}`);
  return `${note ? note + '\n\n' : ''}${lines.length ? '**Phân công:**\n' + lines.join('\n') : ''}`;
}

async function runTeam(request, resendIndex = -1, attach = null) {
  if (busy) return;
  const conv = currentConv();
  let userMsg;
  if (resendIndex >= 0) userMsg = conv.messages[resendIndex];
  else {
    if (conv.messages.length === 0) conv.title = cut(request.replace(/\s+/g, ' '), 50).replace('\n…(đã rút gọn)', '…');
    userMsg = { who: 'user', kind: 'user', text: request };
    if (attach && attach.files.length) { userMsg.files = attach.files; userMsg.fileText = attach.text; }
    pushMessage(userMsg);
    renderConvList();
  }
  const fileText = userMsg.fileText || '';
  const filesBlock = (n) => (fileText ? `\n\nTỆP MEM ĐÍNH KÈM:\n${cut(fileText, n)}\n` : '');
  const turnStart = conv.messages.length; // tin của đội bắt đầu từ đây
  const leader = settings.leader;
  const members = settings.members.filter((m) => m.enabled);
  abortCtl = new AbortController();
  downModels = new Set();
  noted = new Set();
  const signal = abortCtl.signal;
  const hist = historyText(conv, turnStart - 1, 12000);

  try {
    if (!members.length) throw new Error('Đội chưa có thành viên nào đang bật.');
    // 1) Trưởng nhóm lập kế hoạch
    setBusy(true, `${leader.name} đang chia việc…`);
    const planPrompt = `${hist}YÊU CẦU MỚI CỦA MEM:\n${request}${filesBlock(150000)}\n\nTHÀNH VIÊN TRONG ĐỘI:\n${rosterText(members)}\n\n`
      + 'Hãy chia việc. Chỉ giao cho người cần thiết (có thể 1 người nếu việc đơn giản), mỗi việc nêu rõ cần làm gì, dùng số liệu nào. '
      + 'Nếu có việc tính toán thì nên giao thêm cho người phản biện kiểm tra. Thứ tự trong danh sách là thứ tự làm.\n'
      + (fileText ? 'Thành viên chỉ đọc được đoạn đầu của tệp đính kèm, nên trong từng việc hãy chép kèm các số liệu, nội dung cần thiết lấy từ tệp.\n' : '')
      + 'Chỉ trả về JSON đúng dạng: {"nhan_xet": "1-2 câu tóm tắt cách làm", "phan_cong": [{"thanh_vien": "<id>", "viec": "<việc cụ thể>"}]}';
    const planRes = await callPerson(leader, leader.role, planPrompt, { json: true, signal });
    let plan = parseJsonLoose(planRes.text);
    let assigns = normalizeAssignments(plan, members);
    if (!assigns.length) {
      assigns = members.map((m) => ({ member: m, task: 'Góp ý và làm phần việc thuộc chuyên môn của bạn cho yêu cầu này.' }));
      plan = { nhan_xet: plan && plan.nhan_xet ? plan.nhan_xet : 'Mình giao cả đội cùng góp ý theo chuyên môn.' };
    }
    pushMessage({ who: leader.id, kind: 'leader', model: planRes.used.model, text: planMessage(plan.nhan_xet, assigns) });

    const maxRounds = settings.mode === 'nhanh' ? 1 : Math.max(1, settings.maxRounds | 0);
    for (let round = 1; round <= maxRounds; round++) {
      // 2) Thành viên làm lần lượt, người sau đọc được phần của người trước
      for (const a of assigns) {
        const m = a.member;
        setBusy(true, `${m.name} đang làm…`);
        const ctx = transcriptText(conv, turnStart, 9000, 3500);
        const userPrompt = `${cut(hist, 3000)}YÊU CẦU CỦA MEM:\n${cut(request, 4000)}${filesBlock(6000)}\n\nTRAO ĐỔI TRONG NHÓM ĐẾN LÚC NÀY:\n${ctx}\n\n`
          + `VIỆC TRƯỞNG NHÓM GIAO CHO BẠN (${m.name}):\n${a.task}\n\nHãy làm đúng phần việc của mình, dựa trên kết quả của người khác nếu có. Không chào hỏi.`;
        try {
          const r = await callPerson(m, m.role, userPrompt, { signal });
          pushMessage({ who: m.id, kind: 'member', model: r.used.model, text: r.text });
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          pushMessage({ who: 'system', kind: 'system', text: `${m.name} không làm được: ${e.message}` });
        }
      }
      if (settings.mode === 'nhanh' || round === maxRounds) break;

      // 3) Trưởng nhóm xem xét, quyết định làm thêm hay chốt
      setBusy(true, `${leader.name} đang xem xét…`);
      const reviewPrompt = `YÊU CẦU CỦA MEM:\n${request}${filesBlock(60000)}\n\nTRAO ĐỔI TRONG NHÓM:\n${transcriptText(conv, turnStart, 60000, 12000)}\n\n`
        + `THÀNH VIÊN:\n${rosterText(members)}\n\nLẦN XEM XÉT ${round}: kiểm tra kết quả đã đủ, đúng chưa. `
        + 'Nếu còn sai hoặc thiếu thì giao việc sửa cho đúng người. Nếu đã đạt thì đặt xong = true.\n'
        + 'Chỉ trả về JSON đúng dạng: {"xong": true|false, "nhan_xet": "1-2 câu", "phan_cong": [{"thanh_vien": "<id>", "viec": "<việc cần sửa/bổ sung>"}]}';
      const rv = await callPerson(leader, leader.role, reviewPrompt, { json: true, signal });
      const review = parseJsonLoose(rv.text) || { xong: true };
      const more = normalizeAssignments(review, members);
      const done = review.xong === true || review.xong === 'true' || !more.length;
      pushMessage({ who: leader.id, kind: 'leader', model: rv.used.model, text: done ? (review.nhan_xet || 'Kết quả đã đạt, mình tổng hợp.') : planMessage(review.nhan_xet, more) });
      if (done) break;
      assigns = more;
    }

    // 4) Trưởng nhóm tổng hợp kết quả cuối
    setBusy(true, `${leader.name} đang tổng hợp kết quả…`);
    const finalPrompt = `${cut(hist, 6000)}YÊU CẦU CỦA MEM:\n${request}${filesBlock(100000)}\n\nTOÀN BỘ TRAO ĐỔI TRONG NHÓM:\n${transcriptText(conv, turnStart, 80000, 20000)}\n\n`
      + 'KẾT QUẢ CUỐI: viết câu trả lời hoàn chỉnh gửi Mem bằng Markdown. Mở đầu bằng kết luận chính. '
      + 'Gộp phần đúng của các thành viên, sửa theo ý phản biện, giữ bảng tính và đơn vị. '
      + 'Cuối cùng có mục "Cần kiểm tra lại" liệt kê số liệu, văn bản, đơn giá chưa chắc chắn. Không nhắc tới cách đội làm việc.';
    const fin = await callPerson(leader, leader.role, finalPrompt, { signal });
    pushMessage({ who: leader.id, kind: 'final', model: fin.used.model, text: fin.text });
  } catch (e) {
    if (e.name === 'AbortError') pushMessage({ who: 'system', kind: 'system', text: 'Đã dừng theo yêu cầu.' });
    else {
      let hint = '';
      if (e.kind === 'auth') hint = ' Kiểm tra lại key trong Cài đặt.';
      else if (e.kind === 'rate') hint = ' Đã hết lượt miễn phí tạm thời, hãy thử lại sau ít phút hoặc đổi mô hình.';
      else if (e.kind === 'network') hint = ' Kiểm tra mạng, hoặc bấm "Kiểm tra" trong Cài đặt để biết nhà cung cấp nào dùng được.';
      pushMessage({ who: 'system', kind: 'system', text: `Lỗi: ${e.message}${hint}` });
    }
  } finally {
    abortCtl = null;
    setBusy(false);
  }
}

// ================= Tệp đính kèm =================
// Trang web không tự mở được thư mục trên máy; Mem chọn tệp hoặc thư mục, trang đọc nội dung rồi gửi kèm cho đội.
let pending = []; // { name, size, status: 'reading'|'ok'|'skip'|'error', text, note }
const TEXT_EXT = ['txt', 'csv', 'tsv', 'md', 'json', 'xml', 'html', 'htm'];
const GEMINI_EXT = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const MAX_FILES = 30;
const MAX_TOTAL_CHARS = 300000;

function extOf(name) { const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/); return m ? m[1] : ''; }

function geminiForFiles() {
  if (settings.leader.provider === 'gemini' && settings.leader.model) return settings.leader.model;
  const p = (settings.pool || []).find((x) => x.provider === 'gemini');
  return p ? p.model : 'gemini-2.5-flash';
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toLocaleDateString('vi-VN');
  return String(v).replace(/\s+/g, ' ');
}

async function readOne(file) {
  const ext = extOf(file.name);
  if (TEXT_EXT.includes(ext)) return { text: await file.text() };
  if (ext === 'xlsx' || ext === 'xlsm') {
    if (!window.readXlsxFile) throw new Error('thiếu tệp read-excel-file.min.js');
    const sheets = await window.readXlsxFile(file, { getSheets: true });
    const out = [];
    for (const sh of sheets) {
      const rows = await window.readXlsxFile(file, { sheet: sh.name });
      const lines = rows.slice(0, 3000).map((r) => r.map(cellText).join('\t').replace(/\t+$/, '')).filter((l) => l.trim());
      if (lines.length) out.push(`[Sheet: ${sh.name}]\n` + lines.join('\n'));
    }
    return { text: out.join('\n\n'), note: 'Excel: lấy giá trị đã tính, không lấy công thức' };
  }
  if (ext === 'docx') {
    if (!window.mammoth) throw new Error('thiếu tệp mammoth.browser.min.js');
    const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { text: r.value };
  }
  if (GEMINI_EXT[ext]) {
    if (file.size > 15 * 1024 * 1024) throw new Error('tệp lớn hơn 15 MB');
    if (settings.demo) return { text: `(Chạy thử) Nội dung giả của ${file.name}.` };
    if (!keys.gemini) throw new Error('cần key Gemini để đọc PDF và ảnh');
    const text = await callModel({
      provider: 'gemini', model: geminiForFiles(), keys, temperature: 0,
      system: 'Bạn chép lại nội dung tài liệu kỹ thuật thành văn bản.',
      user: 'Chép lại toàn bộ nội dung tệp này thành văn bản tiếng Việt: giữ nguyên số liệu, đơn vị, tiêu đề; bảng chép thành bảng Markdown; '
        + 'bản vẽ thì liệt kê các ghi chú, kích thước, cao độ, tên thiết bị đọc được. Không tóm tắt, không bình luận.',
      inline: { mimeType: GEMINI_EXT[ext], data: toBase64(await file.arrayBuffer()) },
    });
    return { text, note: 'Gemini đọc giúp' };
  }
  if (['doc', 'xls'].includes(ext)) throw new Error('định dạng cũ, hãy lưu lại thành .docx hoặc .xlsx');
  if (['dwg', 'dxf', 'rvt'].includes(ext)) throw new Error('bản vẽ CAD, hãy xuất ra PDF rồi đính kèm');
  return { skip: true };
}

async function addFiles(fileList) {
  const files = [...fileList];
  let skipped = 0;
  for (const f of files) {
    if (pending.filter((p) => p.status !== 'skip').length >= MAX_FILES) { skipped++; continue; }
    const item = { name: f.webkitRelativePath || f.name, size: f.size, status: 'reading' };
    pending.push(item);
    renderPending();
    try {
      const r = await readOne(f);
      if (r.skip) { item.status = 'skip'; skipped++; pending = pending.filter((p) => p !== item); }
      else { item.status = 'ok'; item.text = r.text || ''; item.note = r.note || ''; }
    } catch (e) {
      item.status = 'error';
      item.note = e.message;
    }
    renderPending();
  }
  if (skipped) toast(`Bỏ qua ${skipped} tệp không đọc được (chỉ đọc txt, csv, xlsx, docx, pdf, ảnh) hoặc quá ${MAX_FILES} tệp.`, 6000);
}

function renderPending() {
  const box = $('#pending');
  box.innerHTML = '';
  box.hidden = !pending.length;
  for (const p of pending) {
    const label = p.status === 'reading' ? 'đang đọc…'
      : p.status === 'error' ? 'lỗi: ' + p.note
        : `${(p.text || '').length.toLocaleString('vi-VN')} ký tự`;
    box.append(el('span', { class: 'chip ' + p.status, title: p.note || '' }, '📎 ' + p.name + ' · ' + label,
      el('button', { class: 'x', title: 'Bỏ tệp', onclick: () => { pending = pending.filter((x) => x !== p); renderPending(); } }, '✕')));
  }
}

function takeAttachments() {
  const ok = pending.filter((p) => p.status === 'ok');
  let text = '';
  const files = [];
  for (const p of ok) {
    let t = `### Tệp: ${p.name}${p.note ? ' (' + p.note + ')' : ''}\n${p.text}\n\n`;
    if (text.length + t.length > MAX_TOTAL_CHARS) {
      t = t.slice(0, Math.max(0, MAX_TOTAL_CHARS - text.length)) + '\n…(đã rút gọn vì tệp quá dài)\n';
      toast('Tệp đính kèm quá dài, phần cuối đã bị cắt bớt.', 6000);
    }
    text += t;
    files.push({ name: p.name, chars: p.text.length });
    if (text.length >= MAX_TOTAL_CHARS) break;
  }
  pending = [];
  renderPending();
  return { files, text };
}

// ================= Cài đặt =================
let availModels = { gemini: [], groq: [], openrouter: [] };

function openSettings(tab = 'keys') {
  renderSettings();
  showTab(tab);
  $('#settings').showModal();
}
function showTab(tab) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.pane').forEach((p) => { p.hidden = p.id !== 'pane-' + tab; });
}

function providerSelect(value, onchange) {
  const s = el('select', { onchange: (e) => onchange(e.target.value) });
  for (const p of ['gemini', 'groq', 'openrouter']) s.append(el('option', { value: p, selected: p === value }, PROVIDERS[p].name));
  return s;
}
function modelInput(person) {
  const listId = 'dl-' + person.provider;
  return el('input', { value: person.model || '', list: listId, placeholder: 'Tên mô hình', oninput: (e) => { person.model = e.target.value.trim(); saveSettings(); } });
}
function refreshDatalists() {
  for (const p of ['gemini', 'groq', 'openrouter']) {
    const dl = $('#dl-' + p);
    dl.innerHTML = '';
    for (const m of availModels[p] || []) dl.append(el('option', { value: m }));
  }
}

function personCard(person, isLeader) {
  const roleTa = el('textarea', { rows: 4, oninput: (e) => { person.role = e.target.value; saveSettings(); } });
  roleTa.value = person.role;
  const prov = providerSelect(person.provider, (v) => { person.provider = v; person.model = ''; saveSettings(); renderSettings(); });
  return el('div', { class: 'card' },
    el('div', { class: 'row' },
      el('div', { class: 'avatar', style: `background:${person.color}` }, initials(person.name)),
      el('input', { class: 'grow', value: person.name, oninput: (e) => { person.name = e.target.value; saveSettings(); } }),
      isLeader ? el('span', { class: 'badge' }, 'Trưởng nhóm') : el('label', { class: 'chk' },
        el('input', { type: 'checkbox', checked: person.enabled, onchange: (e) => { person.enabled = e.target.checked; saveSettings(); } }), 'Bật'),
      isLeader ? null : el('button', {
        class: 'icon', title: 'Xoá thành viên', onclick: () => {
          if (!confirm(`Xoá ${person.name}?`)) return;
          settings.members = settings.members.filter((x) => x !== person); saveSettings(); renderSettings();
        },
      }, '✕')),
    el('div', { class: 'row' }, prov, modelInput(person)),
    el('label', { class: 'lbl' }, 'Vai trò, thế mạnh (lời dặn cho AI):'), roleTa);
}

function renderSettings() {
  // Key
  for (const p of ['gemini', 'groq', 'openrouter']) $('#key-' + p).value = keys[p] || '';
  $('#remember').checked = settings.rememberKeys;
  // Đội
  const team = $('#teamList');
  team.innerHTML = '';
  team.append(personCard(settings.leader, true));
  for (const m of settings.members) team.append(personCard(m, false));
  refreshDatalists();
  // Tuỳ chọn
  $('#maxRounds').value = settings.maxRounds;
  $('#temperature').value = settings.temperature;
  $('#demo').checked = settings.demo;
  $('#poolInfo').textContent = (settings.pool || []).length
    ? 'Mô hình dự phòng: ' + settings.pool.map((p) => p.model).join(', ')
    : 'Chưa có mô hình dự phòng (bấm "Kiểm tra key và tự xếp đội").';
}

async function testAndAssign() {
  const btn = $('#autoAssign');
  btn.disabled = true;
  const out = $('#keyStatus');
  out.innerHTML = '';
  const ok = {};
  for (const p of ['gemini', 'groq', 'openrouter']) {
    const k = keys[p];
    const line = el('div', {}, `${PROVIDERS[p].name}: `);
    out.append(line);
    if (!k) { line.append(el('span', { class: 'sub' }, 'chưa nhập key')); continue; }
    line.append(el('span', { class: 'sub' }, 'đang kiểm tra…'));
    try {
      const ms = await listModels(p, k);
      availModels[p] = ms;
      ok[p] = ms;
      line.lastChild.replaceWith(el('span', { class: 'ok' }, `dùng được (${ms.length} mô hình)`));
    } catch (e) {
      availModels[p] = [];
      const hint = e.kind === 'network' ? ` (có thể ${PROVIDERS[p].name} không cho gọi từ trình duyệt; dùng nhà cung cấp khác)` : '';
      line.lastChild.replaceWith(el('span', { class: 'err' }, e.message + hint));
    }
  }
  const leaderPick = pickLeaderModel(ok);
  if (!leaderPick) {
    btn.disabled = false;
    out.append(el('div', { class: 'err' }, 'Chưa có key nào dùng được, nên chưa xếp đội.'));
    return;
  }
  Object.assign(settings.leader, leaderPick);
  const pool = buildMemberPool(ok, leaderPick);
  const enabled = settings.members.filter((m) => m.enabled);
  if (pool.length) enabled.forEach((m, i) => Object.assign(m, pool[i % pool.length]));
  else enabled.forEach((m) => Object.assign(m, leaderPick));
  settings.pool = pool.slice(0, 8);
  saveSettings();
  renderSettings();
  out.append(el('div', { class: 'ok' }, `Đã xếp: Trưởng nhóm dùng ${leaderPick.model}; ${enabled.length} thành viên dùng ${new Set(enabled.map((m) => m.model)).size} mô hình khác nhau. Xem ở thẻ "Đội".`));
  btn.disabled = false;
}

function bindSettings() {
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  for (const p of ['gemini', 'groq', 'openrouter']) {
    $('#key-' + p).addEventListener('change', (e) => {
      const v = e.target.value.trim();
      if (v) keys[p] = v; else delete keys[p];
      saveKeys();
    });
  }
  $('#remember').addEventListener('change', (e) => { settings.rememberKeys = e.target.checked; saveSettings(); saveKeys(); });
  $('#showKeys').addEventListener('change', (e) => {
    for (const p of ['gemini', 'groq', 'openrouter']) $('#key-' + p).type = e.target.checked ? 'text' : 'password';
  });
  $('#clearKeys').addEventListener('click', () => {
    if (!confirm('Xoá toàn bộ key khỏi trình duyệt này?')) return;
    keys = {}; saveKeys(); renderSettings(); toast('Đã xoá key.');
  });
  $('#autoAssign').addEventListener('click', testAndAssign);
  $('#addMember').addEventListener('click', () => {
    const n = settings.members.length;
    settings.members.push({
      id: 'tv' + Date.now().toString(36), name: 'Thành viên mới', color: MEMBER_COLORS[n % MEMBER_COLORS.length], enabled: true,
      provider: settings.pool[0] ? settings.pool[0].provider : 'groq', model: settings.pool[0] ? settings.pool[0].model : '',
      role: 'Bạn là ... Chuyên ... Luôn trả lời bằng tiếng Việt.',
    });
    saveSettings(); renderSettings();
  });
  $('#resetTeam').addEventListener('click', () => {
    if (!confirm('Đưa đội về mặc định? Vai trò bạn đã sửa sẽ mất.')) return;
    settings.leader = clone(DEFAULT_LEADER); settings.members = clone(DEFAULT_MEMBERS); saveSettings(); renderSettings();
    toast('Đã khôi phục. Bấm "Kiểm tra key và tự xếp đội" để chọn lại mô hình.');
  });
  $('#maxRounds').addEventListener('change', (e) => { settings.maxRounds = Math.min(4, Math.max(1, parseInt(e.target.value, 10) || 2)); saveSettings(); });
  $('#temperature').addEventListener('change', (e) => { settings.temperature = Math.min(1, Math.max(0, parseFloat(e.target.value) || 0.4)); saveSettings(); });
  $('#demo').addEventListener('change', (e) => { settings.demo = e.target.checked; saveSettings(); renderChat(); });
  $('#exportTeam').addEventListener('click', () => download('doi-ai-cai-dat.json', JSON.stringify({ leader: settings.leader, members: settings.members }, null, 2), 'application/json'));
  $('#importTeam').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j.leader || !Array.isArray(j.members)) throw new Error('Tệp không đúng dạng.');
      settings.leader = j.leader; settings.members = j.members; saveSettings(); renderSettings(); toast('Đã nạp cấu hình đội.');
    } catch (err) { toast('Không nạp được: ' + err.message); }
    e.target.value = '';
  });
  $('#wipeAll').addEventListener('click', () => {
    if (!confirm('Xoá TOÀN BỘ dữ liệu (key, đội, các cuộc trò chuyện) trên trình duyệt này?')) return;
    localStorage.clear(); sessionStorage.clear(); location.reload();
  });
  $('#closeSettings').addEventListener('click', () => $('#settings').close());
}

// ================= Ngăn kéo cuộc trò chuyện =================
function openDrawer() { renderConvList(); $('#drawer').classList.add('open'); $('#scrim').hidden = false; }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#scrim').hidden = true; }

function exportConv() {
  const c = currentConv();
  const lines = [`# ${c.title}`, ''];
  for (const m of c.messages) {
    const info = speakerInfo(m);
    lines.push(`### ${m.kind === 'final' ? '[KẾT QUẢ] ' : ''}${info.name}${info.sub ? ' (' + info.sub + ')' : ''} — ${new Date(m.time).toLocaleString('vi-VN')}`, '', m.text, '');
  }
  download((c.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'doi-ai') + '.md', lines.join('\n'));
}

// ================= Khởi động =================
function init() {
  bindSettings();
  $('#menu').addEventListener('click', openDrawer);
  $('#scrim').addEventListener('click', closeDrawer);
  $('#newConv').addEventListener('click', () => { if (busy) return toast('Đội đang làm việc.'); newConv(); renderConvList(); renderChat(); closeDrawer(); });
  $('#exportConv').addEventListener('click', exportConv);
  $('#openSettings').addEventListener('click', () => openSettings('keys'));
  $('#mode').value = settings.mode;
  $('#mode').addEventListener('change', (e) => { settings.mode = e.target.value; saveSettings(); });
  const input = $('#input');
  const send = () => {
    const t = input.value.trim();
    if (busy) return;
    if (pending.some((p) => p.status === 'reading')) { toast('Đợi đọc xong tệp đính kèm rồi gửi.'); return; }
    if (!t) { if (pending.length) toast('Hãy gõ việc cần làm với các tệp này.'); return; }
    if (!settings.demo && !hasAnyKey()) { openSettings('keys'); return; }
    input.value = '';
    input.style.height = '';
    runTeam(t, -1, takeAttachments());
  };
  $('#send').addEventListener('click', send);
  // Nút là <label for=...> nên tự mở hộp chọn tệp, kể cả khi đội đang làm; Enter/Space cũng mở được.
  for (const id of ['#attachBtn', '#folderBtn']) {
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $(id).click(); } });
  }
  for (const id of ['#pickFiles', '#pickFolder']) {
    $(id).addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  }
  $('#stop').addEventListener('click', () => { if (abortCtl) abortCtl.abort(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
  input.addEventListener('input', () => { input.style.height = ''; input.style.height = Math.min(input.scrollHeight, 200) + 'px'; });
  renderChat();
  const miss = missingFiles();
  if (miss.length) showBanner(`Trang thiếu tệp: ${miss.join(', ')}. Hãy tải các tệp này lên cùng chỗ với index.html (không để trong thư mục con) rồi tải lại trang.`);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
function showBanner(msg) {
  let b = $('#banner');
  if (!b) { b = el('div', { id: 'banner', role: 'alert' }); document.body.prepend(b); }
  b.textContent = msg;
}
// Lỗi bất ngờ của trang: hiện ra cho người dùng thay vì im lặng.
window.addEventListener('error', (e) => { showBanner('Lỗi trang: ' + (e.message || e.error) + '. Hãy chụp màn hình gửi lại.'); });
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason || {};
  showBanner('Lỗi trang: ' + (r.message || r) + '. Hãy chụp màn hình gửi lại.');
  try { setBusy(false); } catch { /* bỏ qua */ }
});
document.addEventListener('DOMContentLoaded', init);
})();
