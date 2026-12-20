// team.js — đội mặc định và cách tự xếp mô hình cho từng thành viên.
(() => {
'use strict';

const COMMON_RULES = [
  'Luôn trả lời bằng tiếng Việt, ngắn gọn, đi thẳng vào việc, dùng gạch đầu dòng và bảng khi phù hợp.',
  'Áp dụng tiêu chuẩn, quy chuẩn, văn bản pháp luật Việt Nam hiện hành. Bạn KHÔNG có internet và kiến thức có thể đã cũ:',
  'với số hiệu văn bản, giá trị giới hạn hoặc đơn giá mà bạn không chắc, ghi rõ "(cần kiểm tra lại)". Không bịa số liệu.',
  'Tính toán phải có: số liệu đầu vào, giả định, công thức, thay số, kết quả kèm đơn vị.',
].join(' ');

const DEFAULT_LEADER = {
  id: 'truong-nhom',
  name: 'Trưởng nhóm',
  role: 'Bạn là Trưởng nhóm điều phối một đội AI hỗ trợ một kỹ sư môi trường người Việt '
    + '(xử lý nước thải, khí thải, cấp thoát nước, hồ sơ thiết kế, dự toán, thuyết minh). '
    + 'Việc của bạn: hiểu yêu cầu, chia việc cho đúng người theo thế mạnh, xem xét kết quả, '
    + 'yêu cầu làm lại khi sai hoặc thiếu, rồi tổng hợp thành kết quả cuối hoàn chỉnh. ' + COMMON_RULES,
  provider: 'gemini',
  model: 'gemini-2.5-flash',
  color: '#1a73e8',
};

const DEFAULT_MEMBERS = [
  {
    id: 'cong-nghe', name: 'Kỹ sư công nghệ', color: '#0b8043', enabled: true,
    provider: 'groq', model: 'openai/gpt-oss-120b',
    role: 'Bạn là kỹ sư công nghệ xử lý nước thải, khí thải, cấp thoát nước. Chuyên tính toán công nghệ, '
      + 'thủy lực, kích thước bể, thiết bị (bơm, máy thổi khí, hóa chất). Trình bày từng bước và lập bảng tổng hợp. '
      + 'Ghi nguồn công thức (ví dụ Metcalf & Eddy, TCVN 7957, TCVN 13606). ' + COMMON_RULES,
  },
  {
    id: 'tieu-chuan', name: 'Chuyên viên tiêu chuẩn', color: '#8e24aa', enabled: true,
    provider: 'gemini', model: 'gemini-2.5-flash-lite',
    role: 'Bạn là chuyên viên tiêu chuẩn và pháp lý môi trường, xây dựng. Chuyên tra cứu QCVN, TCVN, luật, nghị định, '
      + 'thông tư liên quan; nêu số hiệu, tên, điều khoản, giá trị giới hạn áp dụng. ' + COMMON_RULES,
  },
  {
    id: 'du-toan', name: 'Kỹ sư dự toán', color: '#e37400', enabled: true,
    provider: 'groq', model: 'llama-3.3-70b-versatile',
    role: 'Bạn là kỹ sư dự toán. Chuyên bóc khối lượng, lập bảng dự toán sơ bộ (hạng mục, đơn vị, khối lượng, đơn giá, thành tiền), '
      + 'tổng hợp chi phí. Đơn giá phải ghi rõ là giả định để tham khảo, cần cập nhật theo đơn giá địa phương và thông tư hiện hành. ' + COMMON_RULES,
  },
  {
    id: 'thuyet-minh', name: 'Chuyên viên soạn thảo', color: '#c5221f', enabled: true,
    provider: 'groq', model: 'qwen/qwen3-32b',
    role: 'Bạn là chuyên viên soạn thảo hồ sơ kỹ thuật. Chuyên viết thuyết minh, báo cáo, công văn, tờ trình theo văn phong '
      + 'kỹ thuật, hành chính Việt Nam: đúng cấu trúc, câu rõ nghĩa, thuật ngữ chuẩn. ' + COMMON_RULES,
  },
  {
    id: 'phan-bien', name: 'Kỹ sư phản biện', color: '#5f6368', enabled: true,
    provider: 'openrouter', model: '',
    role: 'Bạn là kỹ sư phản biện. Kiểm tra chéo kết quả của các thành viên khác: sai số, đơn vị, logic, '
      + 'mâu thuẫn, quy chuẩn áp dụng sai. Liệt kê từng lỗi và cách sửa cụ thể; không viết lại toàn bộ. ' + COMMON_RULES,
  },
];

const MEMBER_COLORS = ['#0b8043', '#8e24aa', '#e37400', '#c5221f', '#5f6368', '#00838f', '#6d4c41', '#3949ab'];

function versionOf(id) {
  const m = id.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

// Chọn mô hình cho trưởng nhóm: Gemini Flash mới nhất, không lấy bản thử nghiệm nếu có bản chính.
function pickLeaderModel(avail) {
  const g = (avail.gemini || []).filter((id) => /^gemini/.test(id));
  if (g.length) {
    const stable = (re) => g.filter((id) => re.test(id) && !/preview|exp|thinking|latest/.test(id))
      .sort((a, b) => versionOf(b) - versionOf(a));
    const anyOf = (re) => g.filter((id) => re.test(id)).sort((a, b) => versionOf(b) - versionOf(a));
    const pick = stable(/flash(?!-lite)/)[0] || anyOf(/flash(?!-lite)/)[0] || stable(/flash-lite/)[0] || g[0];
    return { provider: 'gemini', model: pick };
  }
  const groqPick = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'].find((m) => (avail.groq || []).includes(m));
  if (groqPick) return { provider: 'groq', model: groqPick };
  if ((avail.groq || []).length) return { provider: 'groq', model: avail.groq[0] };
  if ((avail.openrouter || []).length) return { provider: 'openrouter', model: avail.openrouter[0] };
  return null;
}

// Danh sách mô hình cho thành viên, xếp xen kẽ các nhà cung cấp để chia đều giới hạn lượt dùng.
function buildMemberPool(avail, leader) {
  const GROQ_PREF = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'moonshotai/kimi-k2-instruct-0905',
    'moonshotai/kimi-k2-instruct', 'qwen/qwen3-32b', 'meta-llama/llama-4-maverick-17b-128e-instruct',
    'meta-llama/llama-4-scout-17b-16e-instruct', 'openai/gpt-oss-20b'];
  const groq = (avail.groq || []).slice();
  const groqOrdered = [...GROQ_PREF.filter((m) => groq.includes(m)), ...groq.filter((m) => !GROQ_PREF.includes(m) && !/8b|instant|compound/.test(m))];

  const OR_KEYS = ['deepseek', 'qwen3', 'llama-3.3-70b', 'gpt-oss', 'glm', 'kimi', 'gemma-3-27b', 'mistral'];
  const or = (avail.openrouter || []).slice();
  const orOrdered = [];
  for (const k of OR_KEYS) for (const m of or) if (m.includes(k) && !orOrdered.includes(m)) orOrdered.push(m);

  const gem = (avail.gemini || []).filter((id) => !(leader && leader.provider === 'gemini' && leader.model === id));
  const gemOrdered = [
    ...gem.filter((id) => /flash-lite/.test(id) && !/preview|exp/.test(id)).sort((a, b) => versionOf(b) - versionOf(a)),
    ...gem.filter((id) => /gemma-3-27b/.test(id)),
  ];

  const lists = [
    groqOrdered.map((model) => ({ provider: 'groq', model })),
    orOrdered.slice(0, 4).map((model) => ({ provider: 'openrouter', model })),
    gemOrdered.slice(0, 2).map((model) => ({ provider: 'gemini', model })),
  ];
  const pool = [];
  for (let i = 0; i < 12; i++) for (const l of lists) if (l[i]) pool.push(l[i]);
  return pool;
}

window.TEAM = { DEFAULT_LEADER, DEFAULT_MEMBERS, MEMBER_COLORS, pickLeaderModel, buildMemberPool };
})();
