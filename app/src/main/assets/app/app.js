/* Quản lý văn bản & công việc 2.2 — chạy offline trên máy tính bảng Android hoặc máy tính (mở index.html).
   Dữ liệu lưu trong bộ nhớ trình duyệt/ứng dụng trên máy. Sổ văn bản mật được mã hóa AES-GCM bằng mật khẩu sổ mật. */
(() => {
'use strict';

/* ================= Hằng số ================= */
const KEY = 'qlvb.v1';
const NHAC_KEY = 'qlvb.nhac';
const TASK_ST = ['Chưa thực hiện', 'Đang thực hiện', 'Hoàn thành', 'Tạm dừng', 'Hủy'];
const OUT_ST = ['Chưa gửi', 'Đã gửi', 'Chờ phản hồi', 'Đang xử lý', 'Hoàn thành', 'Tạm dừng', 'Hủy'];
const IN_ST = ['Chưa giao xử lý', 'Đang xử lý', 'Hoàn thành'];
const CLOSED = ['Hoàn thành', 'Hủy'];
const LAP = ['Không lặp', 'Hàng tuần', 'Hàng tháng', 'Hàng quý', '6 tháng', 'Hàng năm'];
const DO_MAT = ['Thường', 'Mật', 'Tối mật', 'Tuyệt mật'];
const PREFIX_BOOK = {
  'Công văn': 'CV', 'Tờ trình': 'TTr', 'Giấy mời': 'GM', 'Báo cáo': 'BC', 'Kế hoạch': 'KH', 'Phương án': 'PA',
  'Hướng dẫn': 'HD', 'Quyết định': 'QĐ', 'Thông báo': 'TB', 'Biên bản': 'BB', 'Chương trình': 'CTr', 'Giấy giới thiệu': 'GGT',
};
const PREFIX = { incoming: 'in', outgoing: 'out', tasks: 'cv', staff: 'cb', meetings: 'lh', secret: 'sm' };
const LISTS = { incoming: 'incoming', outgoing: 'outgoing', tasks: 'tasks', staff: 'staff', meetings: 'meetings', secret: 'secret' };
const LABEL = { incoming: 'văn bản đến', outgoing: 'văn bản đi', tasks: 'công việc', staff: 'cán bộ', meetings: 'lịch họp', secret: 'văn bản mật' };
const TITLES = { dash: 'Tổng quan', incoming: 'Văn bản đến', outgoing: 'Văn bản đi', tasks: 'Công việc', meetings: 'Lịch họp', secret: 'Sổ văn bản mật', catalog: 'Danh mục' };
const TAB_OF = { secret: 'outgoing', meetings: 'tasks' };
const DEFAULTS = {
  incoming: () => ({ ngayDen: todayStr(), mucDo: 'Thường', doMat: 'Thường' }),
  outgoing: () => ({ ngayDi: todayStr(), mucDo: 'Thường', trangThai: 'Chưa gửi', doMat: 'Thường', loai: 'Công văn', soBan: 2 }),
  tasks: () => ({ trangThai: 'Chưa thực hiện', tienDo: 0, ngayGiao: todayStr(), lap: 'Không lặp' }),
  meetings: () => ({ ngay: todayStr(), gio: '08:00' }),
  staff: () => ({}),
};
const AUTO_LOCK_MS = 10 * 60 * 1000;
const PBKDF2_ITER = 250000;
const KIEM_TRA = 'QLVB-SO-MAT-OK';

/* ================= Tiện ích ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const uid = (p) => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const todayStr = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const dayNum = (s) => { if (!s) return NaN; const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
const diffDays = (a, b) => dayNum(a) - dayNum(b);
const fmtDate = (s) => (s ? s.split('-').reverse().join('/') : '');
const dupKey = (...p) => norm(p.join('|'));
const addUnique = (list, v) => { const s = String(v ?? '').trim(); if (s && !/^(dien|chon|tu dong)(\s|$)/.test(norm(s)) && !list.includes(s)) list.push(s); };
const clean = (s) => String(s ?? '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
const textsOf = (o) => Object.values(o).filter((v) => typeof v === 'string');
const isHint = (s) => /^(dien|chon|tu dong)(\s|$)/.test(norm(s));
const yearOf = (iso) => String(iso || '').slice(0, 4);

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, d));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
function nextHan(han, lap) {
  if (lap === 'Hàng tuần') return addDays(han, 7);
  if (lap === 'Hàng tháng') return addMonths(han, 1);
  if (lap === 'Hàng quý') return addMonths(han, 3);
  if (lap === '6 tháng') return addMonths(han, 6);
  if (lap === 'Hàng năm') return addMonths(han, 12);
  return '';
}
function mondayOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return addDays(iso, -((day + 6) % 7));
}

function toISO(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date) return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return ymd(+m[3], +m[2], +m[1]);
  return '';
}

/* ================= Lưu trữ ================= */
const blank = () => ({
  staff: [], leaders: [], units: [],
  docTypes: Object.keys(PREFIX_BOOK),
  priorities: ['Thường', 'Khẩn', 'Hỏa tốc'],
  incoming: [], outgoing: [], tasks: [], meetings: [], secret: [],
  settings: { viet: 'CAX', ten: 'Công an xã Hải Hưng', offset: {} },
  security: null,
  savedAt: null,
});

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) return Object.assign(blank(), JSON.parse(raw));
  } catch (e) {
    console.error('Lỗi đọc dữ liệu', e);
    if (raw) { try { localStorage.setItem(KEY + '.hong', raw); } catch (_) { /* bỏ qua */ } }
  }
  return blank();
}

let S = load();

function persist() {
  S.savedAt = new Date().toISOString();
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {
    toast('Không lưu được: bộ nhớ đầy. Hãy xuất sao lưu rồi xóa bớt dữ liệu.', true);
  }
}

/* ================= Số văn bản ================= */
const prefixOf = (book) => PREFIX_BOOK[book] || (String(book || '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase() || 'VB');
const numOf = (d) => {
  if (typeof d.so === 'number' && d.so > 0) return d.so;
  const m = String(d.soKyHieu || '').match(/^\s*(\d+)/);
  return m ? Number(m[1]) : 0;
};
const numLabel = (d) => { const n = numOf(d); return n ? `${n}${d.soHau || ''}` : (d.soKyHieu || ''); };
const offsetKey = (secret, book, nam) => (secret ? 'M' : 'T') + '|' + book + '|' + nam;
function lastNumber(secret, book, nam) {
  let max = 0;
  (secret ? S.secret : S.outgoing).forEach((d) => {
    if (d.loai === book && yearOf(d.ngayDi) === String(nam)) max = Math.max(max, numOf(d));
  });
  return max;
}
function nextNumber(secret, book, nam) {
  const off = Number((S.settings.offset || {})[offsetKey(secret, book, nam)] || 0);
  return Math.max(off, lastNumber(secret, book, nam)) + 1;
}
const kyHieuOf = (so, soHau, book) => `${so}${soHau || ''}/${prefixOf(book)}-${S.settings.viet || 'CAX'}`;
function nextSoDen(nam) {
  let max = 0;
  S.incoming.forEach((d) => { if (yearOf(d.ngayDen) === String(nam)) max = Math.max(max, Number(d.soDen) || 0); });
  return max + 1;
}

/* ================= Mật khẩu & mã hóa ================= */
const ENC = new TextEncoder();
const DEC = new TextDecoder();
let SECRET_KEY = null;              // khóa sổ mật, chỉ giữ trong bộ nhớ
let SECRET_CACHE = new Map();       // nội dung đã giải mã, chỉ có khi sổ đang mở
let lastAct = Date.now();
const touch = () => { lastAct = Date.now(); };

const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const randB64 = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));

async function deriveBits(pw, saltB64) {
  const base = await crypto.subtle.importKey('raw', ENC.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(saltB64), iterations: PBKDF2_ITER, hash: 'SHA-256' }, base, 256));
}
async function deriveAes(pw, saltB64) {
  const base = await crypto.subtle.importKey('raw', ENC.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: PBKDF2_ITER, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, ENC.encode(JSON.stringify(obj)));
  return b64(iv) + ':' + b64(ct);
}
async function unseal(key, s) {
  const [iv, ct] = String(s).split(':');
  return JSON.parse(DEC.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct))));
}

function kiemMatKhau(mk) {
  if (mk.length < 10) return 'Mật khẩu phải có ít nhất 10 ký tự.';
  let n = 0;
  [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].forEach((r) => { if (r.test(mk)) n++; });
  return n < 3 ? 'Mật khẩu cần ít nhất 3 loại: chữ thường, chữ hoa, số, ký tự đặc biệt.' : '';
}
const hasNumPw = () => !!(S.security && S.security.numSalt);
const hasSecretPw = () => !!(S.security && S.security.secSalt);

async function checkNumPw(pw) {
  if (!hasNumPw() || !pw) return false;
  return (await deriveBits(pw, S.security.numSalt)) === S.security.numHash;
}
async function setNumPw(pw) {
  const salt = randB64(16);
  S.security = { ...(S.security || {}), numSalt: salt, numHash: await deriveBits(pw, salt) };
}
async function unlockSecret(pw) {
  if (!hasSecretPw() || !pw) return false;
  try {
    const key = await deriveAes(pw, S.security.secSalt);
    if ((await unseal(key, S.security.secVerifier)) === KIEM_TRA) { SECRET_KEY = key; touch(); return true; }
  } catch (e) { /* sai mật khẩu */ }
  return false;
}
async function decryptCache() {
  SECRET_CACHE = new Map();
  for (const r of S.secret) {
    try { SECRET_CACHE.set(r.id, await unseal(SECRET_KEY, r.enc)); } catch (e) { /* bỏ qua dòng hỏng */ }
  }
}
function lockSecret() { SECRET_KEY = null; SECRET_CACHE = new Map(); }

// Đặt hoặc đổi mật khẩu sổ mật. Khi đổi, mã hóa lại toàn bộ sổ bằng khóa mới (kiểm tra xong mới ghi).
async function changeSecretPw(oldPw, newPw) {
  const salt = randB64(16);
  const newKey = await deriveAes(newPw, salt);
  let newEnc = null;
  if (hasSecretPw()) {
    if (!oldPw) throw new Error('Nhập mật khẩu sổ mật hiện tại để đổi mật khẩu.');
    const oldKey = await deriveAes(oldPw, S.security.secSalt);
    if ((await unseal(oldKey, S.security.secVerifier)) !== KIEM_TRA) throw new Error('Mật khẩu sổ mật hiện tại không đúng.');
    newEnc = [];
    for (const r of S.secret) newEnc.push(await seal(newKey, await unseal(oldKey, r.enc)));
  }
  const verifier = await seal(newKey, KIEM_TRA);
  if (newEnc) S.secret.forEach((r, i) => { r.enc = newEnc[i]; });
  S.security = { ...(S.security || {}), secSalt: salt, secVerifier: verifier };
  SECRET_KEY = newKey;
  touch();
  await decryptCache();
}

setInterval(() => {
  if (SECRET_KEY && Date.now() - lastAct > AUTO_LOCK_MS) {
    lockSecret();
    if (view === 'secret') render();
    toast('Sổ văn bản mật đã tự khóa sau 10 phút không thao tác.');
  }
}, 30000);

/* ================= Nghiệp vụ ================= */
const isOpenTask = (t) => !CLOSED.includes(t.trangThai) && t.trangThai !== 'Tạm dừng';
const isOpenOut = (d) => !['Hoàn thành', 'Hủy', 'Tạm dừng'].includes(d.trangThai);
const findDoc = (kind, id) => (kind === 'in' ? S.incoming : S.outgoing).find((x) => x.id === id) || null;

// Văn bản đến không có trạng thái riêng: suy ra từ các công việc được giao từ văn bản đó.
function incomingStatus(d) {
  const ts = S.tasks.filter((t) => t.refKind === 'in' && t.refId === d.id);
  if (!ts.length) return 'Chưa giao xử lý';
  return ts.every((t) => CLOSED.includes(t.trangThai)) ? 'Hoàn thành' : 'Đang xử lý';
}
const isOpenIn = (d) => incomingStatus(d) !== 'Hoàn thành';

function dueInfo(han, closed) {
  if (!han) return { cls: '', txt: 'Chưa có hạn' };
  if (closed) return { cls: 'done', txt: 'Hạn ' + fmtDate(han) };
  const d = diffDays(han, todayStr());
  if (d < 0) return { cls: 'late', txt: `Quá hạn ${-d} ngày` };
  if (d === 0) return { cls: 'today', txt: 'Hết hạn hôm nay' };
  if (d <= 7) return { cls: 'soon', txt: `Còn ${d} ngày` };
  return { cls: '', txt: 'Hạn ' + fmtDate(han) };
}

function agenda() {
  const items = [];
  S.tasks.forEach((t) => { if (isOpenTask(t) && t.han) items.push({ kind: 'Công việc', title: t.ten, who: t.chuTri, han: t.han, go: ['tasks', t.id] }); });
  S.incoming.forEach((d) => { if (isOpenIn(d) && d.hanXuLy) items.push({ kind: 'VB đến', title: `${d.soKyHieu} — ${d.trichYeu}`, who: d.canBo, han: d.hanXuLy, go: ['incoming', d.id] }); });
  S.outgoing.forEach((d) => { if (isOpenOut(d) && d.hanPhanHoi) items.push({ kind: 'VB đi', title: `${d.soKyHieu} — ${d.trichYeu}`, who: d.canBo, han: d.hanPhanHoi, go: ['outgoing', d.id] }); });
  return items.sort((a, b) => a.han.localeCompare(b.han));
}

// Công việc lặp lại: khi hoàn thành kỳ này thì tự tạo kỳ kế tiếp.
function spawnNext(t) {
  if (!t.lap || t.lap === 'Không lặp' || !t.han) return null;
  const nx = {
    ...t, id: uid('cv'), createdAt: new Date().toISOString(), han: nextHan(t.han, t.lap),
    trangThai: 'Chưa thực hiện', tienDo: 0, ngayGiao: todayStr(), ngayHoanThanh: '', ketQua: '', fileKetQua: '',
  };
  S.tasks.push(nx);
  return nx;
}

function refLabel(t) {
  if (!t.refKind) return 'Công việc độc lập';
  const d = findDoc(t.refKind, t.refId);
  const pre = t.refKind === 'in' ? 'VB đến' : 'VB đi';
  return `${pre}: ${d ? d.soKyHieu : (t.refText || '(đã xóa)')}`;
}

/* ================= Giao diện chung ================= */
const dlg = document.getElementById('dlg');
let view = 'dash';
let formCtx = null;
let pendingYes = null;
let pendingNhac = null;
const ui = {
  incoming: { q: '', loai: '', mucDo: '', st: '' },
  outgoing: { q: '', loai: '', mucDo: '', st: '' },
  tasks: { q: '', st: '', nguon: '' },
  meetings: { q: '' },
};

let toastTimer = 0;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 2800);
}

function openDialog(body, foot = '') {
  if (dlg.open) dlg.close();
  dlg.innerHTML = `<div class="dlg-body">${body}</div>${foot ? `<div class="dlg-foot">${foot}</div>` : ''}`;
  dlg.showModal();
}

dlg.addEventListener('close', () => {
  if (!pendingNhac) return;
  try {
    const cur = JSON.parse(localStorage.getItem(NHAC_KEY) || 'null') || { ngay: '', keys: [] };
    const base = cur.ngay === pendingNhac.ngay ? cur.keys : [];
    localStorage.setItem(NHAC_KEY, JSON.stringify({ ngay: pendingNhac.ngay, keys: [...new Set([...base, ...pendingNhac.keys])] }));
  } catch (e) { /* bỏ qua */ }
  pendingNhac = null;
});

const badge = (txt, c) => (txt ? `<span class="badge b-${c}">${esc(txt)}</span>` : '');
const prioCls = (p) => (p === 'Hỏa tốc' ? 'red' : p === 'Khẩn' ? 'amber' : 'gray');
const stCls = (s) => ({
  'Hoàn thành': 'green', 'Đã gửi': 'blue', 'Đang thực hiện': 'blue', 'Đang xử lý': 'blue',
  'Chờ phản hồi': 'amber', 'Tạm dừng': 'gray', 'Hủy': 'gray',
}[s] || 'light');
const opt = (arr, blankOpt = false) => [...(blankOpt ? [{ v: '', l: '— Chọn —' }] : []), ...arr.map((x) => ({ v: x, l: x }))];
const emptyHTML = (msg) => `<div class="empty">${esc(msg)}</div>`;
const kv = (k, v) => `<dt>${esc(k)}</dt><dd>${esc(v || '—')}</dd>`;

/* ================= Thẻ danh sách ================= */
function incomingCard(d) {
  const st = incomingStatus(d);
  const due = dueInfo(d.hanXuLy, st === 'Hoàn thành');
  return `<article class="card" data-act="view" data-kind="incoming" data-id="${d.id}">
    <div class="card-top">${d.soDen ? `<span class="chip-so">Số đến ${esc(d.soDen)}</span>` : ''}${badge(d.mucDo, prioCls(d.mucDo))}${badge(d.loai, 'type')}<span class="code">${esc(d.soKyHieu)}</span></div>
    <h4>${esc(d.trichYeu)}</h4>
    <p class="meta">Từ: ${esc(d.coQuanGui || '—')}<br>Ngày đến ${fmtDate(d.ngayDen)} · Xử lý: ${esc(d.donViXuLy || '—')} · ${esc(d.canBo || '—')}</p>
    <div class="card-foot">${badge(st, stCls(st))}<span class="due ${due.cls}">${esc(due.txt)}</span></div>
  </article>`;
}

function outgoingCard(d) {
  const closed = ['Hoàn thành', 'Hủy'].includes(d.trangThai);
  const due = dueInfo(d.hanPhanHoi, closed);
  return `<article class="card" data-act="view" data-kind="outgoing" data-id="${d.id}">
    <div class="card-top">${badge(d.mucDo, prioCls(d.mucDo))}${badge(d.loai, 'type')}<span class="code">${esc(d.soKyHieu)}</span></div>
    <h4>${esc(d.trichYeu)}</h4>
    <p class="meta">Gửi: ${esc(d.coQuanNhan || '—')}<br>Ngày đi ${fmtDate(d.ngayDi)} · Soạn: ${esc(d.donViSoanThao || '—')} · ${esc(d.canBo || '—')}</p>
    <div class="card-foot">${badge(d.trangThai, stCls(d.trangThai))}<span class="due ${due.cls}">${esc(due.txt)}</span></div>
  </article>`;
}

function taskCard(t) {
  const due = dueInfo(t.han, CLOSED.includes(t.trangThai));
  const pct = Math.max(0, Math.min(100, Number(t.tienDo) || 0));
  const list = TASK_ST.includes(t.trangThai) ? TASK_ST : [t.trangThai, ...TASK_ST];
  return `<article class="card" data-act="view" data-kind="tasks" data-id="${t.id}">
    <h4>${esc(t.ten)}</h4>
    <p class="meta">Chủ trì: ${esc(t.chuTri || '—')}${t.phoiHop ? ' · Phối hợp: ' + esc(t.phoiHop) : ''}<br>${esc(refLabel(t))} · Hạn ${fmtDate(t.han) || '—'}${t.lap && t.lap !== 'Không lặp' ? ' · ' + esc(t.lap) : ''}</p>
    <div class="progress" aria-label="Tiến độ ${pct}%"><i style="width:${pct}%"></i></div>
    <div class="card-foot">
      <select data-change="taskStatus" data-id="${t.id}" aria-label="Trạng thái công việc">
        ${list.map((s) => `<option${s === t.trangThai ? ' selected' : ''}>${esc(s)}</option>`).join('')}
      </select>
      <span class="pct">${pct}%</span><span class="due ${due.cls}">${esc(due.txt)}</span>
    </div>
  </article>`;
}

function meetingCard(m) {
  const past = m.ngay < todayStr();
  return `<article class="card" data-act="view" data-kind="meetings" data-id="${m.id}">
    <div class="card-top"><span class="code">${fmtDate(m.ngay)}${m.gio ? ' · ' + esc(m.gio) : ''}</span>${past ? badge('Đã qua', 'gray') : badge('Sắp họp', 'blue')}</div>
    <h4>${esc(m.ten)}</h4>
    <p class="meta">${m.diaDiem ? 'Địa điểm: ' + esc(m.diaDiem) + '<br>' : ''}${m.thanhPhan ? 'Thành phần: ' + esc(m.thanhPhan) : ''}</p>
  </article>`;
}

/* ================= Tổng quan ================= */
function renderDash() {
  const today = todayStr();
  const ag = agenda();
  const openTasks = S.tasks.filter(isOpenTask).length;
  const doneTasks = S.tasks.filter((t) => t.trangThai === 'Hoàn thành').length;
  const counted = S.tasks.filter((t) => t.trangThai !== 'Hủy').length;
  const rate = counted ? Math.round((doneTasks / counted) * 100) : 0;
  const late = ag.filter((i) => diffDays(i.han, today) < 0).length;
  const todayN = ag.filter((i) => diffDays(i.han, today) === 0).length;
  const soon = ag.filter((i) => { const d = diffDays(i.han, today); return d > 0 && d <= 7; }).length;
  const urgent = ag.filter((i) => diffDays(i.han, today) <= 7);
  const meets = S.meetings.filter((m) => m.ngay >= today && diffDays(m.ngay, today) <= 7)
    .sort((a, b) => (a.ngay + (a.gio || '')).localeCompare(b.ngay + (b.gio || '')));
  const stat = (label, n, cls = '') => `<div class="stat ${cls}"><b>${n}</b><span>${label}</span></div>`;
  return `
    <div class="quick"><button class="primary big" data-act="scanCamera" data-kind="incoming">📷 Chụp văn bản đến để nhập tự động</button></div>
    <section class="stats">
      ${stat('Văn bản đến', S.incoming.length)}
      ${stat('Văn bản đi', S.outgoing.length)}
      ${stat('Công việc đang mở', openTasks)}
      ${stat('Tỷ lệ hoàn thành', rate + '%')}
      ${stat('Quá hạn', late, 'late')}
      ${stat('Hết hạn hôm nay', todayN, 'today')}
      ${stat('Sắp đến hạn (7 ngày)', soon, 'soon')}
    </section>
    <h2>Cần xử lý ngay</h2>
    ${urgent.length
      ? `<ul class="agenda">${urgent.slice(0, 80).map((i) => {
          const d = diffDays(i.han, today);
          const cls = d < 0 ? 'late' : d === 0 ? 'today' : 'soon';
          const txt = d < 0 ? `Quá hạn ${-d} ngày` : d === 0 ? 'Hết hạn hôm nay' : `Còn ${d} ngày`;
          return `<li class="ag ${cls}" data-act="view" data-kind="${i.go[0]}" data-id="${i.go[1]}">
            <div><span class="kind">${esc(i.kind)}</span><b>${esc(i.title)}</b></div>
            <div class="meta">${esc(i.who || 'Chưa phân công')} · Hạn ${fmtDate(i.han)} · <span class="due ${cls}">${txt}</span></div>
          </li>`;
        }).join('')}</ul>`
      : emptyHTML('Không có việc quá hạn hoặc sắp đến hạn.')}
    <h2>Lịch họp 7 ngày tới</h2>
    ${meets.length
      ? `<div class="cards">${meets.map(meetingCard).join('')}</div>`
      : emptyHTML('Không có lịch họp trong 7 ngày tới.')}
    <p class="muted" style="margin-top:18px">Có ${ag.length} việc đang mở có hạn xử lý. Chạm vào một việc để xem chi tiết.</p>
    <p class="muted" style="font-size:13px">Quản lý văn bản 2.2</p>`;
}

/* ================= Danh sách có lọc ================= */
function toolbarHTML(v) {
  if (v === 'meetings') {
    return `<div class="toolbar"><input type="search" class="search" data-filter="q" value="${esc(ui.meetings.q)}" placeholder="Tìm tên cuộc họp, địa điểm…" aria-label="Tìm kiếm"><button data-act="tasksView">Công việc</button><button class="primary" data-act="new" data-kind="meetings">+ Lịch họp</button></div>`;
  }
  const f = ui[v];
  const search = `<input type="search" class="search" data-filter="q" value="${esc(f.q)}" placeholder="Tìm số, trích yếu, người, đơn vị…" aria-label="Tìm kiếm">`;
  const sel = (key, label, options) => `<select data-filter="${key}" aria-label="${label}">
      <option value="">${label}</option>
      ${options.map((o) => `<option value="${esc(o)}"${f[key] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}
    </select>`;
  if (v === 'incoming') {
    return `<div class="toolbar">${search}${sel('loai', 'Tất cả loại', S.docTypes)}${sel('mucDo', 'Mọi mức độ', S.priorities)}${sel('st', 'Mọi tình trạng', IN_ST)}<button class="primary" data-act="scanCamera" data-kind="incoming">📷 Chụp văn bản đến</button><button data-act="scan" data-kind="incoming">Trích xuất từ file</button><button data-act="new" data-kind="incoming">+ Thêm</button></div>`;
  }
  if (v === 'outgoing') {
    return `<div class="toolbar">${search}${sel('loai', 'Tất cả sổ', S.docTypes)}${sel('mucDo', 'Mọi mức độ', S.priorities)}${sel('st', 'Mọi trạng thái', OUT_ST)}<button data-act="scan" data-kind="outgoing">Trích xuất</button><button data-act="settings">Mật khẩu &amp; cài đặt sổ</button><button data-act="print">In sổ tuần</button><button data-act="secretView">Sổ mật</button><button class="primary" data-act="new" data-kind="outgoing">+ Thêm</button></div>`;
  }
  return `<div class="toolbar">${search}${sel('st', 'Mọi trạng thái', TASK_ST)}${sel('nguon', 'Mọi nguồn', ['Văn bản đến', 'Văn bản đi', 'Độc lập'])}<button data-act="meetingsView">Lịch họp</button><button class="primary" data-act="new" data-kind="tasks">+ Công việc</button></div>`;
}

const refNguon = (t) => (t.refKind === 'in' ? 'Văn bản đến' : t.refKind === 'out' ? 'Văn bản đi' : 'Độc lập');

function drawList() {
  const body = $('#listBody');
  if (!body) return;
  const f = ui[view];
  const q = norm(f.q);
  const hit = (o) => !q || norm(textsOf(o).join(' ')).includes(q);
  let html = '';
  if (view === 'incoming') {
    const rows = S.incoming
      .filter((d) => (!f.loai || d.loai === f.loai) && (!f.mucDo || d.mucDo === f.mucDo) && (!f.st || incomingStatus(d) === f.st) && hit(d))
      .sort((a, b) => (b.ngayDen || '').localeCompare(a.ngayDen || '') || (b.soDen || 0) - (a.soDen || 0));
    html = rows.map(incomingCard).join('');
    if (!rows.length) html = emptyHTML(S.incoming.length ? 'Không có văn bản khớp bộ lọc.' : 'Chưa có văn bản đến. Bấm “📷 Chụp văn bản đến” để chụp ảnh văn bản và tự điền thông tin, hoặc “+ Thêm” để nhập tay.');
  } else if (view === 'outgoing') {
    const rows = S.outgoing
      .filter((d) => (!f.loai || d.loai === f.loai) && (!f.mucDo || d.mucDo === f.mucDo) && (!f.st || d.trangThai === f.st) && hit(d))
      .sort((a, b) => (b.ngayDi || '').localeCompare(a.ngayDi || '') || numOf(b) - numOf(a));
    html = rows.map(outgoingCard).join('');
    if (!rows.length) html = emptyHTML(S.outgoing.length ? 'Không có văn bản khớp bộ lọc.' : 'Chưa có văn bản đi. Văn bản mật lập ở mục “Sổ mật”.');
  } else if (view === 'tasks') {
    const rows = S.tasks
      .filter((t) => (!f.st || t.trangThai === f.st) && (!f.nguon || refNguon(t) === f.nguon) && hit(t))
      .sort((a, b) => (a.han || '9999').localeCompare(b.han || '9999'));
    html = rows.map(taskCard).join('');
    if (!rows.length) html = emptyHTML(S.tasks.length ? 'Không có công việc khớp bộ lọc.' : 'Chưa có công việc nào.');
  } else if (view === 'meetings') {
    const rows = S.meetings.filter(hit)
      .sort((a, b) => (a.ngay + (a.gio || '')).localeCompare(b.ngay + (b.gio || '')));
    html = rows.map(meetingCard).join('');
    if (!rows.length) html = emptyHTML('Chưa có lịch họp. Bấm “+ Lịch họp” để thêm.');
  }
  body.innerHTML = `<div class="cards">${html}</div>`;
}

/* ================= Sổ văn bản mật ================= */
function renderSecret() {
  if (!hasSecretPw()) {
    return `<div class="notice">Chưa đặt mật khẩu sổ văn bản mật. Đặt mật khẩu trước khi lập văn bản mật.</div>
      <div class="toolbar"><button class="primary" data-act="settings">Đặt mật khẩu sổ mật</button></div>`;
  }
  const panel = SECRET_KEY
    ? `<div class="toolbar"><span class="muted">Sổ đang mở, tự khóa sau 10 phút không thao tác.</span><button data-act="lock">Khóa sổ</button><button class="primary" data-act="newSecret">+ Văn bản mật</button></div>`
    : `<div class="notice">Sổ văn bản mật đang khóa. Nhập mật khẩu sổ mật để xem trích yếu và nội dung.</div>
       <div class="toolbar"><input type="password" id="mkMo" placeholder="Mật khẩu sổ mật" autocomplete="off" style="max-width:280px"><button class="primary" data-act="unlock">Mở khóa</button></div>`;
  const rows = [...S.secret].sort((a, b) => (b.ngayDi || '').localeCompare(a.ngayDi || '') || (b.so || 0) - (a.so || 0));
  const body = rows.map((r) => {
    const c = SECRET_CACHE.get(r.id);
    return `<tr><td>${esc(numLabel(r))}</td><td>${esc(r.soKyHieu)}</td><td>${esc(r.loai)}</td><td>${fmtDate(r.ngayDi)}</td><td>${badge(r.doMat, 'red')}</td>
      <td>${c ? esc(c.trichYeu) : '🔒 Nội dung mã hóa'}</td><td>${c ? esc(c.nguoiKy || '') : ''}</td>
      <td><button class="danger-txt" data-act="del" data-kind="secret" data-id="${r.id}">Xóa</button></td></tr>`;
  }).join('');
  return `${panel}
    ${rows.length
      ? `<div class="table-wrap"><table><thead><tr><th>Số</th><th>Ký hiệu</th><th>Sổ</th><th>Ngày</th><th>Độ mật</th><th>Trích yếu</th><th>Người ký</th><th></th></tr></thead><tbody>${body}</tbody></table></div>`
      : emptyHTML('Chưa có văn bản mật.')}`;
}

/* ================= Danh mục ================= */
function renderCatalog() {
  const chips = (key, label) => `
    <section class="cat">
      <h3>${label} <span class="muted">(${S[key].length})</span></h3>
      <div class="chips" style="margin-top:10px">
        ${S[key].map((x) => `<span class="chip">${esc(x)}<button data-act="chipDel" data-list="${key}" data-val="${esc(x)}" aria-label="Xóa ${esc(x)}">×</button></span>`).join('') || '<span class="muted">Chưa có mục nào.</span>'}
      </div>
      <div class="chip-add"><input data-chip="${key}" placeholder="Thêm mục mới…" aria-label="Thêm ${label}"><button data-act="chipAdd" data-list="${key}">Thêm</button></div>
    </section>`;
  const staffRows = S.staff.map((s) => `<tr>
      <td>${esc(s.name)}</td><td>${esc(s.email)}</td><td>${esc(s.unit)}</td><td>${esc(s.title)}</td>
      <td class="nowrap"><button data-act="edit" data-kind="staff" data-id="${s.id}">Sửa</button>
      <button class="danger-txt" data-act="del" data-kind="staff" data-id="${s.id}">Xóa</button></td></tr>`).join('');
  return `
    <section class="cat">
      <div class="cat-head"><h3>Cán bộ <span class="muted">(${S.staff.length})</span></h3>
        <button class="primary" data-act="new" data-kind="staff">+ Thêm cán bộ</button></div>
      ${S.staff.length
        ? `<div class="table-wrap"><table><thead><tr><th>Họ tên</th><th>Email</th><th>Đơn vị / phòng ban</th><th>Chức vụ</th><th></th></tr></thead><tbody>${staffRows}</tbody></table></div>`
        : emptyHTML('Chưa có cán bộ. Cán bộ được chọn khi phân công công việc.')}
    </section>
    ${chips('leaders', 'Lãnh đạo')}
    ${chips('units', 'Đơn vị / cơ quan')}
    ${chips('docTypes', 'Loại văn bản / sổ đăng ký')}
    ${chips('priorities', 'Mức độ')}`;
}

/* ================= Vẽ lại màn hình ================= */
function render() {
  $$('.tabbar [data-tab]').forEach((b) => {
    const on = b.dataset.tab === (TAB_OF[view] || view);
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#pageTitle').textContent = TITLES[view];
  const host = $('#view');
  if (view === 'dash') host.innerHTML = renderDash();
  else if (view === 'catalog') host.innerHTML = renderCatalog();
  else if (view === 'secret') host.innerHTML = renderSecret();
  else { host.innerHTML = toolbarHTML(view) + '<div id="listBody"></div>'; drawList(); }
}

/* ================= Hiển thị chi tiết ================= */
function openDetail(kind, id) {
  if (kind === 'incoming') {
    const d = S.incoming.find((x) => x.id === id);
    if (!d) return;
    const st = incomingStatus(d);
    const tasks = S.tasks.filter((t) => t.refKind === 'in' && t.refId === id);
    openDialog(`
      <h3>${esc(d.soKyHieu)}</h3>
      <p class="lead">${esc(d.trichYeu)}</p>
      <dl class="kv">
        ${kv('Số đến', d.soDen)}${kv('Ngày đến', fmtDate(d.ngayDen))}${kv('Ngày văn bản', fmtDate(d.ngayVB))}${kv('Cơ quan gửi', d.coQuanGui)}
        ${kv('Loại văn bản', d.loai)}${kv('Mức độ', d.mucDo)}${kv('Lãnh đạo chỉ đạo', d.lanhDao)}
        ${kv('Đơn vị xử lý', d.donViXuLy)}${kv('Cán bộ phụ trách', d.canBo)}${kv('Thời hạn báo cáo / xử lý', fmtDate(d.hanXuLy))}
        ${kv('Tình trạng', st)}${kv('Vị trí / link file gốc', d.fileLink)}${kv('Ghi chú', d.ghiChu)}
      </dl>
      ${d.noiDungGoc ? `<h2>Nội dung đã trích xuất</h2><pre class="raw">${esc(d.noiDungGoc)}</pre>` : ''}
      <h2>Công việc từ văn bản này (${tasks.length})</h2>
      ${tasks.map(miniTask).join('') || '<p class="muted">Chưa giao công việc nào.</p>'}`,
      `<button data-act="closeDlg">Đóng</button>
       <button data-act="addTask" data-kind="incoming" data-id="${id}">+ Giao công việc</button>
       <button data-act="edit" data-kind="incoming" data-id="${id}">Sửa</button>
       <button class="danger" data-act="del" data-kind="incoming" data-id="${id}">Xóa</button>`);
  } else if (kind === 'outgoing') {
    const d = S.outgoing.find((x) => x.id === id);
    if (!d) return;
    const tasks = S.tasks.filter((t) => t.refKind === 'out' && t.refId === id);
    const vbDen = S.incoming.find((x) => x.id === d.vbDenId);
    openDialog(`
      <h3>${esc(d.soKyHieu)}</h3>
      <p class="lead">${esc(d.trichYeu)}</p>
      <dl class="kv">
        ${kv('Sổ đăng ký', d.loai)}${kv('Số (cấp tự động)', numLabel(d))}${kv('Ngày đi', fmtDate(d.ngayDi))}${kv('Ngày ký', fmtDate(d.ngayKy))}
        ${kv('Cơ quan nhận', d.coQuanNhan)}${kv('Số bản phát hành', d.soBan)}${kv('Mức độ', d.mucDo)}${kv('Người ký', d.nguoiKy)}
        ${kv('Đơn vị soạn thảo', d.donViSoanThao)}${kv('Cán bộ phụ trách', d.canBo)}
        ${kv('Hạn phản hồi', fmtDate(d.hanPhanHoi))}${kv('Trạng thái', d.trangThai)}
        ${kv('Văn bản đến liên quan', vbDen ? vbDen.soKyHieu : '')}${kv('Kết quả / phản hồi', d.ketQua)}
        ${kv('Vị trí / link file gốc', d.fileLink)}${kv('Ghi chú', d.ghiChu)}
      </dl>
      <h2>Công việc liên quan (${tasks.length})</h2>
      ${tasks.map(miniTask).join('') || '<p class="muted">Chưa có công việc nào.</p>'}`,
      `<button data-act="closeDlg">Đóng</button>
       <button data-act="addTask" data-kind="outgoing" data-id="${id}">+ Giao công việc</button>
       <button data-act="numEdit" data-id="${id}">Sửa số (cần mật khẩu cấp số)</button>
       <button data-act="edit" data-kind="outgoing" data-id="${id}">Sửa</button>
       <button class="danger" data-act="del" data-kind="outgoing" data-id="${id}">Xóa</button>`);
  } else if (kind === 'tasks') {
    const t = S.tasks.find((x) => x.id === id);
    if (!t) return;
    const pct = Math.max(0, Math.min(100, Number(t.tienDo) || 0));
    openDialog(`
      <h3>${esc(t.ten)}</h3>
      <div class="progress" style="margin:12px 0"><i style="width:${pct}%"></i></div>
      <dl class="kv">
        ${kv('Liên kết', refLabel(t))}${kv('Nội dung / yêu cầu', t.noiDung)}${kv('Chủ trì', t.chuTri)}
        ${kv('Phối hợp', t.phoiHop)}${kv('Lặp lại', t.lap)}${kv('Ngày giao', fmtDate(t.ngayGiao))}${kv('Hạn hoàn thành', fmtDate(t.han))}
        ${kv('Trạng thái', t.trangThai)}${kv('Tiến độ', pct + '%')}${kv('Ngày hoàn thành', fmtDate(t.ngayHoanThanh))}
        ${kv('Kết quả', t.ketQua)}${kv('Link file kết quả', t.fileKetQua)}${kv('Ghi chú', t.ghiChu)}
      </dl>`,
      `${t.refKind ? `<button data-act="view" data-kind="${t.refKind === 'in' ? 'incoming' : 'outgoing'}" data-id="${t.refId}">Xem văn bản</button>` : ''}
       <button data-act="closeDlg">Đóng</button>
       <button data-act="edit" data-kind="tasks" data-id="${id}">Sửa</button>
       <button class="danger" data-act="del" data-kind="tasks" data-id="${id}">Xóa</button>`);
  } else if (kind === 'meetings') {
    const m = S.meetings.find((x) => x.id === id);
    if (!m) return;
    openDialog(`
      <h3>${esc(m.ten)}</h3>
      <dl class="kv">${kv('Ngày họp', fmtDate(m.ngay))}${kv('Giờ', m.gio)}${kv('Địa điểm', m.diaDiem)}${kv('Thành phần', m.thanhPhan)}${kv('Ghi chú', m.ghiChu)}</dl>`,
      `<button data-act="closeDlg">Đóng</button>
       <button data-act="edit" data-kind="meetings" data-id="${id}">Sửa</button>
       <button class="danger" data-act="del" data-kind="meetings" data-id="${id}">Xóa</button>`);
  } else if (kind === 'staff') {
    openForm('staff', id);
  }
}

const miniTask = (t) => `<div class="mini" data-act="view" data-kind="tasks" data-id="${t.id}">
  <b>${esc(t.ten)}</b>${badge(t.trangThai, stCls(t.trangThai))}<span class="muted">${esc(t.chuTri || '')}</span>
  <span class="due">${esc(dueInfo(t.han, CLOSED.includes(t.trangThai)).txt)}</span></div>`;

/* ================= Biểu mẫu nhập liệu ================= */
const FIELDS = {
  incoming: [
    { k: 'ngayDen', label: 'Ngày đến', type: 'date', req: 1 },
    { k: 'soKyHieu', label: 'Số / ký hiệu', req: 1 },
    { k: 'ngayVB', label: 'Ngày văn bản', type: 'date' },
    { k: 'coQuanGui', label: 'Cơ quan gửi', type: 'dl', list: 'units', req: 1, wide: 1 },
    { k: 'loai', label: 'Loại văn bản', type: 'sel', opts: () => opt(S.docTypes, true) },
    { k: 'trichYeu', label: 'Trích yếu', type: 'ta', req: 1, wide: 1 },
    { k: 'doMat', label: 'Độ mật (có mật thì không vào sổ này)', type: 'sel', opts: () => opt(DO_MAT) },
    { k: 'mucDo', label: 'Mức độ', type: 'sel', opts: () => opt(S.priorities, true) },
    { k: 'lanhDao', label: 'Lãnh đạo chỉ đạo', type: 'sel', opts: () => opt(S.leaders, true) },
    { k: 'donViXuLy', label: 'Đơn vị xử lý', type: 'sel', opts: () => opt(S.units, true) },
    { k: 'canBo', label: 'Cán bộ phụ trách', type: 'dl', list: 'staff' },
    { k: 'hanXuLy', label: 'Thời hạn báo cáo / xử lý', type: 'date' },
    { k: 'fileLink', label: 'Vị trí / link file gốc', wide: 1 },
    { k: 'ghiChu', label: 'Ghi chú', type: 'ta', wide: 1 },
  ],
  outgoing: [
    { k: 'ngayDi', label: 'Ngày đi', type: 'date', req: 1 },
    { k: 'loai', label: 'Sổ đăng ký (loại văn bản)', type: 'sel', opts: () => opt(S.docTypes), req: 1 },
    { k: 'doMat', label: 'Độ mật (có mật thì vào Sổ mật)', type: 'sel', opts: () => opt(DO_MAT) },
    { k: 'so', label: 'Số (cấp tự động)', type: 'num', lock: 'num', placeholder: '(cấp khi lưu)' },
    { k: 'soHau', label: 'Chữ cái kèm số (VD A)' },
    { k: 'soKyHieu', label: 'Ký hiệu', lock: 'always', placeholder: '(tự ghép khi lưu)', wide: 1 },
    { k: 'trichYeu', label: 'Trích yếu', type: 'ta', req: 1, wide: 1 },
    { k: 'mucDo', label: 'Mức độ', type: 'sel', opts: () => opt(S.priorities, true) },
    { k: 'nguoiKy', label: 'Người ký', type: 'sel', opts: () => opt(S.leaders, true) },
    { k: 'coQuanNhan', label: 'Cơ quan / nơi nhận', type: 'dl', list: 'units', wide: 1 },
    { k: 'soBan', label: 'Số bản phát hành', type: 'num', min: 1 },
    { k: 'donViSoanThao', label: 'Đơn vị soạn thảo', type: 'sel', opts: () => opt(S.units, true) },
    { k: 'canBo', label: 'Cán bộ phụ trách', type: 'dl', list: 'staff' },
    { k: 'ngayKy', label: 'Ngày ký', type: 'date' },
    { k: 'hanPhanHoi', label: 'Hạn phản hồi', type: 'date' },
    { k: 'trangThai', label: 'Trạng thái', type: 'sel', opts: () => opt(OUT_ST) },
    { k: 'vbDenId', label: 'Văn bản đến liên quan', type: 'sel', wide: 1,
      opts: () => [{ v: '', l: '— Không có —' }, ...S.incoming.map((d) => ({ v: d.id, l: `${d.soKyHieu} · ${d.trichYeu}` }))] },
    { k: 'ketQua', label: 'Kết quả / phản hồi', type: 'ta', wide: 1 },
    { k: 'fileLink', label: 'Vị trí / link file gốc', wide: 1 },
    { k: 'ghiChu', label: 'Ghi chú', type: 'ta', wide: 1 },
  ],
  tasks: [
    { k: 'ref', label: 'Gắn với văn bản', type: 'sel', wide: 1,
      opts: () => [
        { v: '', l: '— Công việc độc lập —' },
        ...S.incoming.map((d) => ({ v: 'in:' + d.id, l: `Đến · ${d.soKyHieu} · ${d.trichYeu}` })),
        ...S.outgoing.map((d) => ({ v: 'out:' + d.id, l: `Đi · ${d.soKyHieu} · ${d.trichYeu}` })),
      ] },
    { k: 'ten', label: 'Tên công việc', req: 1, wide: 1 },
    { k: 'noiDung', label: 'Nội dung / yêu cầu xử lý', type: 'ta', wide: 1 },
    { k: 'chuTri', label: 'Chủ trì', type: 'dl', list: 'staff', req: 1 },
    { k: 'phoiHop', label: 'Phối hợp (ngăn cách bằng dấu phẩy)', type: 'dl', list: 'staff' },
    { k: 'ngayGiao', label: 'Ngày giao', type: 'date' },
    { k: 'han', label: 'Hạn hoàn thành', type: 'date', req: 1 },
    { k: 'lap', label: 'Lặp lại (báo cáo định kỳ)', type: 'sel', opts: () => opt(LAP) },
    { k: 'trangThai', label: 'Trạng thái', type: 'sel', opts: () => opt(TASK_ST) },
    { k: 'tienDo', label: 'Tiến độ (%)', type: 'num' },
    { k: 'ngayHoanThanh', label: 'Ngày hoàn thành', type: 'date' },
    { k: 'ketQua', label: 'Kết quả', type: 'ta', wide: 1 },
    { k: 'fileKetQua', label: 'Vị trí / link file kết quả', wide: 1 },
    { k: 'ghiChu', label: 'Ghi chú', type: 'ta', wide: 1 },
  ],
  meetings: [
    { k: 'ten', label: 'Tên cuộc họp', req: 1, wide: 1 },
    { k: 'ngay', label: 'Ngày họp', type: 'date', req: 1 },
    { k: 'gio', label: 'Giờ họp', type: 'time' },
    { k: 'diaDiem', label: 'Địa điểm' },
    { k: 'thanhPhan', label: 'Thành phần', type: 'ta', wide: 1 },
    { k: 'ghiChu', label: 'Ghi chú', type: 'ta', wide: 1 },
  ],
  staff: [
    { k: 'name', label: 'Họ tên', req: 1 },
    { k: 'email', label: 'Email', type: 'email' },
    { k: 'unit', label: 'Đơn vị / phòng ban', type: 'dl', list: 'units' },
    { k: 'title', label: 'Chức vụ' },
  ],
};

function fieldHTML(f, v, unlockedNum) {
  const val = v ?? '';
  const req = f.req ? ' required' : '';
  const locked = f.lock === 'always' || (f.lock === 'num' && !unlockedNum);
  const ro = locked ? ' readonly' : '';
  const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
  const head = `<span>${esc(f.label)}${f.req ? ' <em>*</em>' : ''}</span>`;
  let ctl;
  if (f.type === 'ta') {
    ctl = `<textarea name="${f.k}" rows="2"${req}${ro}>${esc(val)}</textarea>`;
  } else if (f.type === 'sel') {
    let o = f.opts();
    if (val && !o.some((x) => x.v === val)) o = [...o, { v: val, l: val }];
    ctl = `<select name="${f.k}"${req}>${o.map((x) => `<option value="${esc(x.v)}"${x.v === val ? ' selected' : ''}>${esc(x.l)}</option>`).join('')}</select>`;
  } else if (f.type === 'dl') {
    ctl = `<input name="${f.k}" value="${esc(val)}" list="dl-${f.list}" autocomplete="off"${req}${ro}>`;
  } else if (f.type === 'num') {
    ctl = `<input name="${f.k}" type="number" min="${f.min ?? 0}" step="1" value="${esc(val)}"${req}${ro}${ph}>`;
  } else {
    ctl = `<input name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}"${req}${ro}${ph}>`;
  }
  return `<label class="fld${f.wide ? ' wide' : ''}">${head}${ctl}</label>`;
}

function datalists() {
  const names = S.staff.map((s) => s.name).filter(Boolean);
  const list = (id, arr) => `<datalist id="dl-${id}">${arr.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>`;
  return list('staff', names) + list('units', S.units);
}

function openForm(kind, id = null, pre = {}, notice = '', opts = {}) {
  const rec = id ? S[LISTS[kind]].find((x) => x.id === id) : null;
  formCtx = { kind, id, extra: null, numUnlocked: !!opts.numUnlocked };
  const values = rec ? { ...rec } : { ...(DEFAULTS[kind] ? DEFAULTS[kind]() : {}), ...pre };
  if (kind === 'tasks') {
    values.ref = rec ? (rec.refKind ? `${rec.refKind}:${rec.refId}` : '') : (pre.refKind ? `${pre.refKind}:${pre.refId}` : '');
  }
  const title = (rec ? 'Sửa ' : 'Thêm ') + LABEL[kind];
  // Văn bản đi có mật: cần mật khẩu sổ mật nếu sổ chưa mở
  const secretPw = kind === 'outgoing' && hasSecretPw() && !SECRET_KEY
    ? `<label class="fld wide"><span>Mật khẩu sổ mật (chỉ cần khi lập văn bản có độ mật)</span><input type="password" name="mkSoMat" autocomplete="off"></label>`
    : '';
  const hint = kind === 'outgoing' && !rec ? '<p class="muted" style="grid-column:1/-1">Số và ký hiệu tự cấp theo sổ đăng ký khi lưu.</p>' : '';
  openDialog(
    `<h3>${title}</h3>${notice}<form id="frm" class="grid2" autocomplete="off" style="margin-top:14px">
       ${FIELDS[kind].map((f) => fieldHTML(f, values[f.k], formCtx.numUnlocked)).join('')}
       ${secretPw}${hint}
     </form>${datalists()}`,
    `<button type="button" data-act="closeDlg">Hủy</button>
     <button type="submit" form="frm" class="primary">Lưu</button>`
  );
}

/* ================= Lưu, xóa, trạng thái nhanh ================= */
const refNumber = (t) => (findDoc(t.refKind, t.refId) || {}).soKyHieu || t.refText || '';

function upsert(kind, id, v) {
  const list = S[LISTS[kind]];
  if (id) {
    const r = list.find((x) => x.id === id);
    if (r) Object.assign(r, v);
    return;
  }
  list.push({ id: uid(PREFIX[kind]), createdAt: new Date().toISOString(), ...v });
}

const LEARN = {
  incoming: [['units', 'coQuanGui'], ['units', 'donViXuLy'], ['leaders', 'lanhDao']],
  outgoing: [['units', 'coQuanNhan'], ['units', 'donViSoanThao'], ['leaders', 'nguoiKy']],
  staff: [['units', 'unit']],
};

// Lập văn bản có độ mật: ghi vào sổ mật (mã hóa), không vào sổ thường.
async function saveSecret(v, form) {
  if (!hasSecretPw()) { toast('Chưa đặt mật khẩu sổ mật: mở Dữ liệu → Cài đặt sổ.', true); return false; }
  if (!SECRET_KEY) {
    const pw = form.elements.mkSoMat ? form.elements.mkSoMat.value : '';
    if (!(await unlockSecret(pw))) { toast('Mật khẩu sổ mật không đúng.', true); return false; }
    await decryptCache();
  }
  const nam = yearOf(v.ngayDi);
  const so = nextNumber(true, v.loai, nam);
  const body = {
    trichYeu: v.trichYeu, nguoiKy: v.nguoiKy, coQuanNhan: v.coQuanNhan, soBan: v.soBan,
    ghiChu: v.ghiChu, canBo: v.canBo, donViSoanThao: v.donViSoanThao, ketQua: v.ketQua,
  };
  const row = {
    id: uid('sm'), createdAt: new Date().toISOString(), nam, so, soHau: v.soHau || '', loai: v.loai,
    ngayDi: v.ngayDi, doMat: v.doMat, soKyHieu: kyHieuOf(so, v.soHau, v.loai), enc: await seal(SECRET_KEY, body),
  };
  S.secret.push(row);
  SECRET_CACHE.set(row.id, body);
  persist();
  formCtx = null;
  dlg.close();
  toast(`Đã vào sổ văn bản mật, số ${numLabel(row)}.`);
  render();
  return true;
}

async function submitForm() {
  if (!formCtx) return;
  const { kind, id } = formCtx;
  const form = $('#frm');
  if (!form || !form.reportValidity()) return;
  const rec = id ? S[LISTS[kind]].find((x) => x.id === id) : null;
  const v = {};
  for (const f of FIELDS[kind]) {
    const el = form.elements[f.k];
    const val = el ? String(el.value).trim() : '';
    if (f.type === 'num') {
      const n = Math.round(Number(val) || 0);
      v[f.k] = f.k === 'tienDo' ? Math.min(100, Math.max(0, n)) : Math.max(0, n);
    } else v[f.k] = val;
  }
  if (kind === 'staff' && v.email && !/^\S+@\S+\.\S+$/.test(v.email)) { toast('Email chưa đúng định dạng.', true); return; }

  if (kind === 'incoming') {
    if (v.doMat !== 'Thường') { toast('Văn bản có độ mật không vào sổ văn bản đến không mật.', true); return; }
    v.soDen = rec && rec.soDen ? rec.soDen : nextSoDen(yearOf(v.ngayDen));
  }

  if (kind === 'outgoing') {
    if (!id && v.doMat !== 'Thường') { await saveSecret(v, form); return; }
    v.doMat = 'Thường';
    if (!id) {
      const so = nextNumber(false, v.loai, yearOf(v.ngayDi));
      v.so = so;
      v.soKyHieu = kyHieuOf(so, v.soHau, v.loai);
    } else if (formCtx.numUnlocked) {
      v.so = Number(v.so) || numOf(rec);
      v.soKyHieu = kyHieuOf(v.so, v.soHau, v.loai);
    } else {
      v.so = numOf(rec);
      v.soKyHieu = rec.soKyHieu;
    }
    delete v.mkSoMat;
  }

  if (kind === 'tasks') {
    const [rk, rid] = String(v.ref || '').split(':');
    const doc = rk && rid ? findDoc(rk, rid) : null;
    v.refKind = doc ? rk : null;
    v.refId = doc ? rid : null;
    v.refText = doc ? doc.soKyHieu : '';
    delete v.ref;
    if (v.trangThai === 'Hoàn thành') { v.tienDo = 100; v.ngayHoanThanh = v.ngayHoanThanh || todayStr(); }
    else v.ngayHoanThanh = '';
  }
  if (formCtx.extra) Object.assign(v, formCtx.extra);

  if (!id && (kind === 'incoming' || kind === 'outgoing')) {
    const key = kind === 'incoming' ? dupKey(v.soKyHieu, v.ngayDen, v.coQuanGui) : dupKey(v.soKyHieu, v.ngayDi, v.coQuanNhan);
    const exists = kind === 'incoming'
      ? S.incoming.some((x) => dupKey(x.soKyHieu, x.ngayDen, x.coQuanGui) === key)
      : S.outgoing.some((x) => dupKey(x.soKyHieu, x.ngayDi, x.coQuanNhan) === key);
    if (exists) { toast('Văn bản này đã có (trùng số, ngày và cơ quan), không lưu lại.', true); return; }
  }
  (LEARN[kind] || []).forEach(([list, key]) => addUnique(S[list], v[key]));
  const wasDone = !!rec && rec.trangThai === 'Hoàn thành';
  upsert(kind, id, v);
  let nx = null;
  if (kind === 'tasks' && v.trangThai === 'Hoàn thành' && !wasDone) nx = spawnNext(v);
  persist();
  formCtx = null;
  dlg.close();
  toast(nx ? `Đã hoàn thành. Tạo kỳ tiếp theo, hạn ${fmtDate(nx.han)}.` : (id ? 'Đã cập nhật.' : 'Đã thêm mới.'));
  render();
}

function ask(msg, yes, label = 'Đồng ý') {
  pendingYes = yes;
  openDialog(`<h3>Xác nhận</h3><p class="lead">${esc(msg)}</p>`,
    `<button data-act="closeDlg">Hủy</button><button class="danger" data-act="confirmYes">${esc(label)}</button>`);
}

function removeRecord(kind, id) {
  ask(`Xóa ${LABEL[kind]} này? Thao tác không thể hoàn tác.`, () => {
    if (kind === 'incoming' || kind === 'outgoing') {
      const rk = kind === 'incoming' ? 'in' : 'out';
      S.tasks.forEach((t) => { if (t.refKind === rk && t.refId === id) t.refText = refNumber(t); });
    }
    if (kind === 'incoming') S.outgoing.forEach((d) => { if (d.vbDenId === id) d.vbDenId = ''; });
    if (kind === 'secret') SECRET_CACHE.delete(id);
    S[LISTS[kind]] = S[LISTS[kind]].filter((x) => x.id !== id);
    persist();
    render();
    toast('Đã xóa.');
  }, 'Xóa');
}

function setTaskStatus(id, st) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return;
  const wasDone = t.trangThai === 'Hoàn thành';
  t.trangThai = st;
  if (st === 'Hoàn thành') { t.tienDo = 100; t.ngayHoanThanh = t.ngayHoanThanh || todayStr(); }
  else t.ngayHoanThanh = '';
  let nx = null;
  if (st === 'Hoàn thành' && !wasDone) nx = spawnNext(t);
  persist();
  drawList();
  toast(nx ? `Đã hoàn thành. Tạo kỳ tiếp theo, hạn ${fmtDate(nx.han)}.` : 'Đã cập nhật trạng thái.');
}

function chipAdd(list) {
  const inp = document.querySelector(`[data-chip="${list}"]`);
  const v = (inp ? inp.value : '').trim();
  if (!v) return;
  if (S[list].some((x) => norm(x) === norm(v))) { toast('Mục này đã có.', true); return; }
  S[list].push(v);
  persist();
  render();
  toast('Đã thêm.');
}

function chipDel(list, val) {
  ask(`Xóa “${val}” khỏi danh sách? Dữ liệu đã nhập không bị thay đổi.`, () => {
    S[list] = S[list].filter((x) => x !== val);
    persist();
    render();
  }, 'Xóa');
}

/* ================= Cài đặt sổ ================= */
function openSettings() {
  const nam = new Date().getFullYear();
  const off = (b) => Number((S.settings.offset || {})[offsetKey(false, b, nam)] || 0);
  const offRows = S.docTypes.map((b) => `<label class="fld"><span>${esc(b)} (${esc(prefixOf(b))})</span>
      <input type="number" min="0" name="off|${esc(b)}" value="${off(b)}"></label>`).join('');
  openDialog(`<h3>Cài đặt sổ và mật khẩu</h3>
    <form id="frmCD" class="grid2" autocomplete="off">
      <div class="wide"><p class="notice" style="margin:0">Sổ văn bản đến không có mật khẩu. Sổ văn bản đi và sổ văn bản mật mỗi sổ có mật khẩu riêng, đặt ở hai mục bên dưới.</p></div>
      <div class="wide"><h2>1. Mật khẩu sổ văn bản đi (cấp số)</h2>
        ${hasNumPw()
          ? '<p class="muted">Đã đặt. Muốn đổi thì nhập mật khẩu hiện tại.</p><label class="fld wide"><span>Mật khẩu cấp số hiện tại</span><input type="password" name="numCu" autocomplete="off"></label>'
          : '<p class="muted">Chưa đặt. Mật khẩu này dùng để sửa số của văn bản đi đã cấp. Tối thiểu 10 ký tự, gồm ít nhất 3 loại: chữ thường, chữ hoa, số, ký tự đặc biệt.</p>'}</div>
      <label class="fld"><span>${hasNumPw() ? 'Mật khẩu cấp số mới' : 'Mật khẩu cấp số'}</span><input type="password" name="num1" autocomplete="new-password"></label>
      <label class="fld"><span>Nhập lại</span><input type="password" name="num2" autocomplete="new-password"></label>
      <div class="wide"><h2>2. Mật khẩu sổ văn bản mật</h2>
        ${hasSecretPw()
          ? '<p class="muted">Đã đặt. Đổi mật khẩu sẽ mã hóa lại toàn bộ sổ mật.</p><label class="fld wide"><span>Mật khẩu sổ mật hiện tại</span><input type="password" name="secCu" autocomplete="off"></label>'
          : '<p class="muted">Chưa đặt. Tối thiểu 10 ký tự, gồm ít nhất 3 loại: chữ thường, chữ hoa, số, ký tự đặc biệt. Ứng dụng không lưu mật khẩu; quên mật khẩu thì không đọc lại được sổ mật.</p>'}</div>
      <label class="fld"><span>${hasSecretPw() ? 'Mật khẩu sổ mật mới' : 'Mật khẩu sổ mật'}</span><input type="password" name="sec1" autocomplete="new-password"></label>
      <label class="fld"><span>Nhập lại</span><input type="password" name="sec2" autocomplete="new-password"></label>
      <div class="wide"><h2>3. Số đã cấp trước khi dùng phần mềm (năm ${nam})</h2>
        <p class="muted">Ghi số cuối đã cấp của từng sổ. Văn bản mới sẽ nhận số tiếp theo.</p></div>
      ${offRows}
      <div class="wide"><h2>4. Đơn vị</h2></div>
      <label class="fld"><span>Ký hiệu đơn vị (sau dấu /)</span><input name="viet" value="${esc(S.settings.viet)}"></label>
      <label class="fld"><span>Tên đơn vị (in trên sổ)</span><input name="ten" value="${esc(S.settings.ten)}"></label>
    </form>`,
    `<button data-act="closeDlg">Hủy</button><button class="primary" data-act="saveSettings">Lưu cài đặt</button>`);
}

async function saveSettings() {
  const form = $('#frmCD');
  if (!form) return;
  const g = (n) => (form.elements[n] ? form.elements[n].value : '');
  const nam = new Date().getFullYear();
  try {
    if (g('num1')) {
      const err = kiemMatKhau(g('num1'));
      if (err) throw new Error(err);
      if (g('num1') !== g('num2')) throw new Error('Mật khẩu cấp số nhập lại chưa khớp.');
      if (hasNumPw() && !(await checkNumPw(g('numCu')))) throw new Error('Mật khẩu cấp số hiện tại không đúng.');
    }
    if (g('sec1')) {
      const err = kiemMatKhau(g('sec1'));
      if (err) throw new Error(err);
      if (g('sec1') !== g('sec2')) throw new Error('Mật khẩu sổ mật nhập lại chưa khớp.');
    }
    if (g('num1')) await setNumPw(g('num1'));
    if (g('sec1')) await changeSecretPw(hasSecretPw() ? g('secCu') : null, g('sec1'));
  } catch (e) {
    toast(e.message || String(e), true);
    return;
  }
  S.settings.viet = g('viet').trim() || 'CAX';
  S.settings.ten = g('ten').trim();
  S.settings.offset = S.settings.offset || {};
  S.docTypes.forEach((b) => { S.settings.offset[offsetKey(false, b, nam)] = Math.max(0, parseInt(g('off|' + b), 10) || 0); });
  persist();
  dlg.close();
  toast('Đã lưu cài đặt.');
  render();
}

/* ================= In sổ theo tuần ================= */
function weekRows(from, to) {
  return S.outgoing
    .filter((d) => d.ngayDi >= from && d.ngayDi <= to)
    .sort((a, b) => (a.loai || '').localeCompare(b.loai || '') || (a.ngayDi || '').localeCompare(b.ngayDi || '') || numOf(a) - numOf(b));
}

function printHTML(from, to) {
  const rows = weekRows(from, to);
  const books = [...new Set(rows.map((d) => d.loai))];
  const head = `<div class="print-head"><div class="print-unit">${esc(S.settings.ten)}</div>
    <h2>SỔ VĂN BẢN ĐI</h2><p>Từ ngày ${fmtDate(from)} đến ngày ${fmtDate(to)}</p></div>`;
  if (!rows.length) return head + '<p>Không có văn bản đi trong khoảng thời gian này.</p>';
  return head + books.map((b) => `<h3>Sổ: ${esc(b)}</h3>
    <table class="print-table"><thead><tr><th>Số</th><th>Ngày</th><th>Ký hiệu</th><th>Trích yếu</th><th>Người ký</th><th>Nơi nhận</th><th>Số bản</th><th>Ghi chú</th></tr></thead>
    <tbody>${rows.filter((d) => d.loai === b).map((d) => `<tr><td>${esc(numLabel(d))}</td><td>${fmtDate(d.ngayDi)}</td><td>${esc(d.soKyHieu)}</td>
      <td>${esc(d.trichYeu)}</td><td>${esc(d.nguoiKy || '')}</td><td>${esc(d.coQuanNhan || '')}</td><td>${esc(d.soBan || '')}</td><td>${esc(d.ghiChu || '')}</td></tr>`).join('')}</tbody></table>`).join('');
}

function openPrint() {
  const mon = mondayOf(todayStr());
  openDialog(`<h3>In sổ văn bản đi theo tuần</h3>
    <div class="grid2">
      <label class="fld"><span>Từ ngày</span><input type="date" id="pFrom" value="${mon}"></label>
      <label class="fld"><span>Đến ngày</span><input type="date" id="pTo" value="${addDays(mon, 6)}"></label>
    </div>
    <p class="muted">Chỉ in văn bản đi thường. Văn bản mật không in ở đây.</p>
    <div id="pPreview" class="print-preview"></div>`,
    `<button data-act="closeDlg">Đóng</button>
     <button data-act="previewPrint">Xem trước</button>
     <button data-act="weekXlsx">Xuất Excel</button>
     <button class="primary" data-act="doPrint">In</button>`);
}

function printRange() {
  const from = ($('#pFrom') || {}).value || mondayOf(todayStr());
  const to = ($('#pTo') || {}).value || addDays(from, 6);
  return { from, to };
}

function doPrint() {
  const { from, to } = printRange();
  let pa = document.getElementById('printArea');
  if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
  pa.innerHTML = printHTML(from, to);
  window.print();
}

/* ================= Nhắc việc ================= */
function nhacItems() {
  const today = todayStr();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out = [];
  S.tasks.forEach((t) => {
    if (isOpenTask(t) && t.han && diffDays(t.han, today) <= 0) {
      out.push({ key: 't|' + t.id + '|' + today, text: `${diffDays(t.han, today) < 0 ? 'Quá hạn' : 'Hết hạn hôm nay'}: ${t.ten} (chủ trì: ${t.chuTri || '—'})`, go: ['tasks', t.id] });
    }
  });
  S.incoming.forEach((d) => {
    if (isOpenIn(d) && d.hanXuLy && diffDays(d.hanXuLy, today) <= 0) {
      out.push({ key: 'v|' + d.id + '|' + today, text: `VB đến ${d.soKyHieu}: thời hạn báo cáo ${fmtDate(d.hanXuLy)}`, go: ['incoming', d.id] });
    }
  });
  S.meetings.forEach((m) => {
    if (m.ngay === today && m.gio) {
      const [h, mi] = m.gio.split(':').map(Number);
      const t = h * 60 + mi;
      if (t - nowMin <= 60 && nowMin - t <= 30) out.push({ key: 'h|' + m.id + '|' + today, text: `Họp lúc ${m.gio}: ${m.ten}${m.diaDiem ? ' — ' + m.diaDiem : ''}`, go: ['meetings', m.id] });
    }
  });
  return out;
}

function checkNhac() {
  if (dlg.open) return;
  const today = todayStr();
  let seen = { ngay: today, keys: [] };
  try {
    const s = JSON.parse(localStorage.getItem(NHAC_KEY) || 'null');
    if (s && s.ngay === today) seen = s;
  } catch (e) { /* bỏ qua */ }
  const fresh = nhacItems().filter((i) => !seen.keys.includes(i.key));
  if (!fresh.length) return;
  pendingNhac = { ngay: today, keys: fresh.map((i) => i.key) };
  openDialog(`<h3>Nhắc việc</h3>
    <p class="lead">Có ${fresh.length} việc cần chú ý:</p>
    <ul class="agenda">${fresh.map((i) => `<li class="ag late" data-act="view" data-kind="${i.go[0]}" data-id="${i.go[1]}"><b>${esc(i.text)}</b></li>`).join('')}</ul>`,
    `<button data-act="closeDlg">Đã xem</button>`);
}

/* ================= Trích xuất văn bản từ ảnh / PDF / DOCX ================= */
let scanKind = 'incoming';
let scanSeq = 0;

function openScanChoice(kind) {
  scanKind = kind;
  openDialog(`
    <h3>Trích xuất ${LABEL[kind]}</h3>
    <p class="muted">Chụp ảnh văn bản hoặc chọn file PDF, DOCX, ảnh có sẵn. Ứng dụng tự đọc và điền số, cơ quan ban hành, ngày ban hành, trích yếu và độ mật. Bạn kiểm tra lại rồi mới lưu.</p>
    <div class="actions-col">
      <button class="primary" data-act="scanCamera" data-kind="${kind}">Chụp ảnh bằng camera</button>
      <button data-act="scanFile" data-kind="${kind}">Chọn file PDF / DOCX / ảnh</button>
    </div>
    <p class="muted">Mẹo: chụp thẳng, đủ sáng, chụp hết phần đầu trang (quốc hiệu, số, ngày).</p>`,
    `<button data-act="closeDlg">Đóng</button>`);
}

async function runExtract(file, kind) {
  if (!window.Extract) { toast('Chưa tải được bộ trích xuất.', true); return; }
  if (file.size > 10 * 1024 * 1024) { toast('File vượt quá 10 MB.', true); return; }
  const seq = ++scanSeq;
  openDialog(`<h3>Đang trích xuất…</h3>
    <p id="scanMsg" class="lead">Bắt đầu đọc “${esc(file.name || 'ảnh chụp')}”…</p>
    <p class="muted">Ảnh chụp có thể mất 10–40 giây. Hãy giữ máy đứng yên.</p>`,
    `<button data-act="closeDlg">Hủy</button>`);
  const setMsg = (m) => { const el = $('#scanMsg'); if (el && seq === scanSeq) el.textContent = m; };
  try {
    const raw = await window.Extract.extractText(file, setMsg);
    if (seq !== scanSeq || !dlg.open) return;
    const p = window.Extract.parseDoc(raw);
    openExtractForm(kind, p, raw, file.name || 'ảnh chụp');
  } catch (err) {
    console.error(err);
    if (seq === scanSeq && dlg.open) dlg.close();
    toast('Không trích xuất được: ' + (err && err.message ? err.message : err), true);
  }
}

function openExtractForm(kind, p, raw, fileName) {
  const today = todayStr();
  const pre = kind === 'incoming'
    ? { ngayDen: today, ngayVB: p.ngayVB, soKyHieu: p.soKyHieu, coQuanGui: p.coQuanGui, trichYeu: p.trichYeu, loai: p.loai, mucDo: p.mucDo, doMat: p.doMat }
    : { ngayDi: today, ngayKy: p.ngayVB, donViSoanThao: p.coQuanGui, trichYeu: p.trichYeu, loai: p.loai || 'Công văn', mucDo: p.mucDo, doMat: p.doMat, trangThai: 'Chưa gửi' };
  const miss = p.thieu.length
    ? `<p class="lead" style="color:var(--amber)">Chưa đọc được: <b>${esc(p.thieu.join(', '))}</b>. Hãy điền thủ công.</p>`
    : '';
  const secretWarn = p.doMat !== 'Thường' && kind === 'incoming'
    ? `<p class="lead" style="color:var(--seal)">Văn bản có dấu “${esc(p.doMat)}”: không lưu vào sổ văn bản đến không mật.</p>`
    : '';
  const notice = `<div class="notice">Đã trích xuất từ “${esc(fileName)}”. Hãy kiểm tra từng trường, đặc biệt số và trích yếu, trước khi lưu.</div>${miss}${secretWarn}`;
  openForm(kind, null, pre, notice);
  formCtx.extra = { noiDungGoc: String(raw || '').slice(0, 4000), nguonTrichXuat: fileName };
}

/* ================= Nhập Excel ================= */
// Đọc một bảng: tìm dòng tiêu đề chứa đủ các cột `must`, rồi lấy theo tên cột (không phụ thuộc vị trí).
function readTable(ws, must) {
  if (!ws || !ws['!ref']) return null;
  const rng = XLSX.utils.decode_range(ws['!ref']);
  const raw = (c, r) => { const x = ws[XLSX.utils.encode_cell({ c, r })]; return x && x.t !== 'e' ? x.v : null; };
  let hdr = -1;
  const last = Math.min(rng.e.r, rng.s.r + 60);
  for (let r = rng.s.r; r <= last && hdr < 0; r++) {
    const heads = [];
    for (let c = rng.s.c; c <= rng.e.c; c++) heads.push(norm(txt(raw(c, r))));
    if (must.every((m) => heads.includes(norm(m)))) hdr = r;
  }
  if (hdr < 0) return null;
  const heads = {};
  for (let c = rng.s.c; c <= rng.e.c; c++) {
    const k = norm(txt(raw(c, hdr)));
    if (k && !(k in heads)) heads[k] = c;
  }
  const col = (...names) => {
    for (const n of names) { const k = norm(n); if (k in heads) return heads[k]; }
    for (const n of names) {
      const k = norm(n);
      const f = Object.keys(heads).find((h) => h.includes(k));
      if (f !== undefined) return heads[f];
    }
    return -1;
  };
  const rows = [];
  for (let r = hdr + 1; r <= rng.e.r; r++) rows.push(r);
  return {
    col,
    get: (c, r) => (c < 0 ? '' : txt(raw(c, r))),
    getRaw: (c, r) => (c < 0 ? null : raw(c, r)),
    rows,
  };
}

function txt(v) {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  if (v instanceof Date) return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  const s = String(v).trim();
  return s.startsWith('#') ? '' : s; // bỏ các ô lỗi công thức (#NAME?, #REF!...)
}

function importStaff(tb) {
  let n = 0, skip = 0;
  const cName = tb.col('Họ tên');
  const cMail = tb.col('Email');
  const cUnit = tb.col('Đơn vị/Phòng ban', 'Đơn vị / phòng ban');
  const cTitle = tb.col('Chức vụ');
  for (const r of tb.rows) {
    const name = tb.get(cName, r);
    if (!name || isHint(name)) continue;
    if (S.staff.some((s) => norm(s.name) === norm(name))) { skip++; continue; }
    S.staff.push({ id: uid('cb'), name, email: tb.get(cMail, r), unit: tb.get(cUnit, r), title: tb.get(cTitle, r) });
    addUnique(S.units, tb.get(cUnit, r));
    n++;
  }
  return { n, skip };
}

function importCatalogLists(tb) {
  const cLead = tb.col('Lãnh đạo');
  const cUnit = tb.col('Đơn vị');
  const cType = tb.col('Loại văn bản');
  const cPrio = tb.col('Mức độ');
  for (const r of tb.rows) {
    addUnique(S.leaders, tb.get(cLead, r));
    addUnique(S.units, tb.get(cUnit, r));
    addUnique(S.docTypes, tb.get(cType, r));
    addUnique(S.priorities, tb.get(cPrio, r));
  }
}

function importWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'array' });
  const find = (name) => { const k = Object.keys(wb.Sheets).find((n) => norm(n) === norm(name)); return k ? wb.Sheets[k] : null; };
  const st = { staff: 0, incoming: 0, outgoing: 0, tasks: 0, meetings: 0, skipped: 0 };
  let found = 0;

  const dm = readTable(find('DANH MỤC'), ['Họ tên', 'Email']);
  if (dm) { found++; const r = importStaff(dm); st.staff += r.n; st.skipped += r.skip; importCatalogLists(dm); }
  const cbSheet = readTable(find('CÁN BỘ'), ['Họ tên', 'Email']);
  if (cbSheet) { found++; const r = importStaff(cbSheet); st.staff += r.n; st.skipped += r.skip; }

  const vi = readTable(find('VĂN BẢN ĐẾN'), ['Số/Ký hiệu', 'Trích yếu']);
  if (vi) {
    found++;
    const c = {
      ngay: vi.col('Ngày đến'), so: vi.col('Số/Ký hiệu'), ngayVB: vi.col('Ngày văn bản'),
      cq: vi.col('Đơn vị/Cơ quan gửi', 'Cơ quan gửi'), loai: vi.col('Loại văn bản'), trich: vi.col('Trích yếu'),
      muc: vi.col('Mức độ'), ld: vi.col('Lãnh đạo chỉ đạo'), dv: vi.col('Đơn vị xử lý'),
      cb: vi.col('Cán bộ phụ trách'), han: vi.col('Hạn xử lý chung', 'Hạn xử lý', 'Thời hạn báo cáo'),
      file: vi.col('File văn bản', 'File gốc'), ghi: vi.col('Ghi chú'), soDen: vi.col('Số đến'),
    };
    const keys = new Set(S.incoming.map((d) => dupKey(d.soKyHieu, d.ngayDen, d.coQuanGui)));
    for (const r of vi.rows) {
      const so = vi.get(c.so, r);
      if (!so || isHint(so)) continue;
      const rec = {
        ngayDen: toISO(vi.getRaw(c.ngay, r)), soKyHieu: so, ngayVB: toISO(vi.getRaw(c.ngayVB, r)),
        coQuanGui: vi.get(c.cq, r), loai: vi.get(c.loai, r), trichYeu: vi.get(c.trich, r),
        mucDo: vi.get(c.muc, r) || 'Thường', lanhDao: vi.get(c.ld, r), donViXuLy: vi.get(c.dv, r),
        canBo: vi.get(c.cb, r), hanXuLy: toISO(vi.getRaw(c.han, r)), fileLink: vi.get(c.file, r), ghiChu: vi.get(c.ghi, r),
        doMat: 'Thường',
      };
      const dn = Number(vi.getRaw(c.soDen, r));
      if (dn > 0) rec.soDen = dn;
      const k = dupKey(rec.soKyHieu, rec.ngayDen, rec.coQuanGui);
      if (keys.has(k)) { st.skipped++; continue; }
      keys.add(k);
      S.incoming.push({ id: uid('in'), createdAt: new Date().toISOString(), ...rec });
      st.incoming++;
      addUnique(S.units, rec.coQuanGui); addUnique(S.units, rec.donViXuLy);
      addUnique(S.leaders, rec.lanhDao); addUnique(S.docTypes, rec.loai); addUnique(S.priorities, rec.mucDo);
    }
  }

  const vo = readTable(find('VĂN BẢN ĐI'), ['Số/Ký hiệu', 'Trích yếu']);
  if (vo) {
    found++;
    const c = {
      ngay: vo.col('Ngày đi'), so: vo.col('Số/Ký hiệu'), ngayKy: vo.col('Ngày ký'),
      cq: vo.col('Cơ quan/Đơn vị nhận', 'Cơ quan nhận'), loai: vo.col('Loại văn bản', 'Sổ đăng ký'), trich: vo.col('Trích yếu'),
      muc: vo.col('Mức độ'), nk: vo.col('Người ký'), dvs: vo.col('Đơn vị soạn thảo'), cb: vo.col('Cán bộ phụ trách'),
      han: vo.col('Hạn xử lý/phản hồi', 'Hạn phản hồi'), tt: vo.col('Trạng thái'), den: vo.col('Văn bản đến liên quan'),
      kq: vo.col('Kết quả xử lý / Phản hồi', 'Kết quả'), file: vo.col('File văn bản', 'File gốc'), ghi: vo.col('Ghi chú'),
      soBan: vo.col('Số bản phát hành', 'Số bản'),
    };
    const keys = new Set(S.outgoing.map((d) => dupKey(d.soKyHieu, d.ngayDi, d.coQuanNhan)));
    for (const r of vo.rows) {
      const so = vo.get(c.so, r);
      if (!so || isHint(so)) continue;
      const denNo = vo.get(c.den, r);
      const denDoc = denNo ? S.incoming.find((d) => norm(d.soKyHieu) === norm(denNo)) : null;
      const rec = {
        ngayDi: toISO(vo.getRaw(c.ngay, r)), soKyHieu: so, ngayKy: toISO(vo.getRaw(c.ngayKy, r)),
        coQuanNhan: vo.get(c.cq, r), loai: vo.get(c.loai, r) || 'Công văn', trichYeu: vo.get(c.trich, r),
        mucDo: vo.get(c.muc, r) || 'Thường', nguoiKy: vo.get(c.nk, r), donViSoanThao: vo.get(c.dvs, r),
        canBo: vo.get(c.cb, r), hanPhanHoi: toISO(vo.getRaw(c.han, r)),
        trangThai: clean(vo.get(c.tt, r)) || 'Chưa gửi', vbDenId: denDoc ? denDoc.id : '',
        ketQua: vo.get(c.kq, r), fileLink: vo.get(c.file, r), ghiChu: vo.get(c.ghi, r),
        doMat: 'Thường', soBan: Number(vo.getRaw(c.soBan, r)) || 0,
      };
      const k = dupKey(rec.soKyHieu, rec.ngayDi, rec.coQuanNhan);
      if (keys.has(k)) { st.skipped++; continue; }
      keys.add(k);
      S.outgoing.push({ id: uid('out'), createdAt: new Date().toISOString(), ...rec });
      st.outgoing++;
      addUnique(S.units, rec.coQuanNhan); addUnique(S.units, rec.donViSoanThao);
      addUnique(S.leaders, rec.nguoiKy); addUnique(S.docTypes, rec.loai);
    }
  }

  const cvSheet = readTable(find('CÔNG VIỆC'), ['Tên công việc', 'Hạn hoàn thành']);
  if (cvSheet) {
    found++;
    const c = {
      nguon: cvSheet.col('Nguồn công việc', 'Nguồn'), so: cvSheet.col('Số/Ký hiệu liên quan'), ten: cvSheet.col('Tên công việc'),
      nd: cvSheet.col('Nội dung/Yêu cầu xử lý', 'Nội dung'), chuTri: cvSheet.col('Chủ trì'), phoi: cvSheet.col('Phối hợp'),
      ngayGiao: cvSheet.col('Ngày giao'), han: cvSheet.col('Hạn hoàn thành'), tt: cvSheet.col('Trạng thái công việc', 'Trạng thái'),
      tien: cvSheet.col('% tiến độ', 'Tiến độ'), ngayHT: cvSheet.col('Ngày hoàn thành'), kq: cvSheet.col('Kết quả xử lý', 'Kết quả'),
      file: cvSheet.col('File kết quả'), ghi: cvSheet.col('Ghi chú'), lap: cvSheet.col('Lặp lại'),
    };
    const keys = new Set(S.tasks.map((t) => dupKey(t.ten, t.han, t.chuTri)));
    for (const r of cvSheet.rows) {
      const ten = cvSheet.get(c.ten, r);
      if (!ten || isHint(ten)) continue;
      const nguon = norm(cvSheet.get(c.nguon, r));
      const so = cvSheet.get(c.so, r);
      let refKind = null, refId = null;
      if (so) {
        const inDoc = S.incoming.find((d) => norm(d.soKyHieu) === norm(so));
        const outDoc = S.outgoing.find((d) => norm(d.soKyHieu) === norm(so));
        if (nguon === 'van ban den' && inDoc) { refKind = 'in'; refId = inDoc.id; }
        else if (nguon === 'van ban di' && outDoc) { refKind = 'out'; refId = outDoc.id; }
        else if (!nguon || nguon !== 'doc lap') {
          if (inDoc) { refKind = 'in'; refId = inDoc.id; } else if (outDoc) { refKind = 'out'; refId = outDoc.id; }
        }
      }
      let tien = Number(cvSheet.getRaw(c.tien, r));
      if (!isFinite(tien)) tien = 0;
      if (tien > 0 && tien < 1) tien *= 100;
      tien = Math.min(100, Math.round(tien));
      const lapRaw = cvSheet.get(c.lap, r);
      const rec = {
        refKind, refId, refText: so, ten, noiDung: cvSheet.get(c.nd, r), chuTri: cvSheet.get(c.chuTri, r),
        phoiHop: cvSheet.get(c.phoi, r), ngayGiao: toISO(cvSheet.getRaw(c.ngayGiao, r)), han: toISO(cvSheet.getRaw(c.han, r)),
        trangThai: clean(cvSheet.get(c.tt, r)) || 'Chưa thực hiện', tienDo: tien,
        ngayHoanThanh: toISO(cvSheet.getRaw(c.ngayHT, r)), ketQua: cvSheet.get(c.kq, r),
        fileKetQua: cvSheet.get(c.file, r), ghiChu: cvSheet.get(c.ghi, r),
        lap: LAP.includes(lapRaw) ? lapRaw : 'Không lặp',
      };
      const k = dupKey(rec.ten, rec.han, rec.chuTri);
      if (keys.has(k)) { st.skipped++; continue; }
      keys.add(k);
      S.tasks.push({ id: uid('cv'), createdAt: new Date().toISOString(), ...rec });
      st.tasks++;
    }
  }

  const lhSheet = readTable(find('LỊCH HỌP'), ['Tên cuộc họp', 'Ngày họp']);
  if (lhSheet) {
    found++;
    const c = {
      ten: lhSheet.col('Tên cuộc họp'), ngay: lhSheet.col('Ngày họp'), gio: lhSheet.col('Giờ họp'),
      dd: lhSheet.col('Địa điểm'), tp: lhSheet.col('Thành phần'), ghi: lhSheet.col('Ghi chú'),
    };
    const keys = new Set(S.meetings.map((m) => dupKey(m.ten, m.ngay, m.gio)));
    for (const r of lhSheet.rows) {
      const ten = lhSheet.get(c.ten, r);
      if (!ten || isHint(ten)) continue;
      const rec = {
        ten, ngay: toISO(lhSheet.getRaw(c.ngay, r)), gio: lhSheet.get(c.gio, r), diaDiem: lhSheet.get(c.dd, r),
        thanhPhan: lhSheet.get(c.tp, r), ghiChu: lhSheet.get(c.ghi, r),
      };
      const k = dupKey(rec.ten, rec.ngay, rec.gio);
      if (keys.has(k)) { st.skipped++; continue; }
      keys.add(k);
      S.meetings.push({ id: uid('lh'), createdAt: new Date().toISOString(), ...rec });
      st.meetings++;
    }
  }

  if (!found) { toast('File này không có các sheet của ứng dụng (DANH MỤC, VĂN BẢN ĐẾN, VĂN BẢN ĐI, CÔNG VIỆC, LỊCH HỌP).', true); return; }
  persist();
  render();
  toast(`Đã nhập ${st.incoming} văn bản đến, ${st.outgoing} văn bản đi, ${st.tasks} công việc, ${st.meetings} lịch họp, ${st.staff} cán bộ. Bỏ qua ${st.skipped} dòng trùng.`);
}

/* ================= Sao lưu & xuất ================= */
function utf8ToB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// Trên Android, cầu nối (AndroidBridge) ghi file vào thư mục Tải xuống; trên máy tính thì tải xuống bình thường.
function saveFile(name, mime, b64) {
  if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
    window.AndroidBridge.saveFile(name, mime, b64);
    return;
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Đã tải xuống ' + name);
}

function exportJson() {
  saveFile(`qlvb-sao-luu-${todayStr()}.json`, 'application/json', utf8ToB64(JSON.stringify(S)));
}

const outRowsOf = (list) => [['STT', 'Sổ đăng ký', 'Số', 'Số/Ký hiệu', 'Ngày đi', 'Ngày ký', 'Cơ quan/Đơn vị nhận', 'Số bản phát hành', 'Trích yếu', 'Mức độ',
  'Người ký', 'Đơn vị soạn thảo', 'Cán bộ phụ trách', 'Hạn phản hồi', 'Trạng thái', 'Văn bản đến liên quan', 'Kết quả xử lý / Phản hồi', 'Vị trí file gốc', 'Ghi chú'],
  ...list.map((d, i) => [i + 1, d.loai, numLabel(d), d.soKyHieu, fmtDate(d.ngayDi), fmtDate(d.ngayKy), d.coQuanNhan, d.soBan || '', d.trichYeu,
    d.mucDo, d.nguoiKy, d.donViSoanThao, d.canBo, fmtDate(d.hanPhanHoi), d.trangThai,
    (S.incoming.find((x) => x.id === d.vbDenId) || {}).soKyHieu || '', d.ketQua, d.fileLink, d.ghiChu])];

function exportXlsx() {
  const wb = XLSX.utils.book_new();
  const inRows = [['STT', 'Số đến', 'Ngày đến', 'Số/Ký hiệu', 'Ngày văn bản', 'Cơ quan gửi', 'Loại văn bản', 'Trích yếu', 'Mức độ',
    'Lãnh đạo chỉ đạo', 'Đơn vị xử lý', 'Cán bộ phụ trách', 'Thời hạn báo cáo', 'Tình trạng xử lý', 'Vị trí file gốc', 'Ghi chú'],
    ...S.incoming.map((d, i) => [i + 1, d.soDen || '', fmtDate(d.ngayDen), d.soKyHieu, fmtDate(d.ngayVB), d.coQuanGui, d.loai, d.trichYeu,
      d.mucDo, d.lanhDao, d.donViXuLy, d.canBo, fmtDate(d.hanXuLy), incomingStatus(d), d.fileLink, d.ghiChu])];
  const taskRows = [['STT', 'Nguồn', 'Số/Ký hiệu liên quan', 'Tên công việc', 'Nội dung/Yêu cầu xử lý', 'Chủ trì', 'Phối hợp',
    'Ngày giao', 'Hạn hoàn thành', 'Lặp lại', 'Trạng thái công việc', '% tiến độ', 'Ngày hoàn thành', 'Kết quả xử lý', 'Vị trí file kết quả', 'Ghi chú'],
    ...S.tasks.map((t, i) => [i + 1, refNguon(t), refNumber(t), t.ten, t.noiDung, t.chuTri, t.phoiHop, fmtDate(t.ngayGiao),
      fmtDate(t.han), t.lap || 'Không lặp', t.trangThai, Number(t.tienDo) || 0, fmtDate(t.ngayHoanThanh), t.ketQua, t.fileKetQua, t.ghiChu])];
  const meetRows = [['STT', 'Tên cuộc họp', 'Ngày họp', 'Giờ họp', 'Địa điểm', 'Thành phần', 'Ghi chú'],
    ...[...S.meetings].sort((a, b) => (a.ngay + (a.gio || '')).localeCompare(b.ngay + (b.gio || '')))
      .map((m, i) => [i + 1, m.ten, fmtDate(m.ngay), m.gio, m.diaDiem, m.thanhPhan, m.ghiChu])];
  const staffRows = [['Họ tên', 'Email', 'Đơn vị / phòng ban', 'Chức vụ'],
    ...S.staff.map((s) => [s.name, s.email, s.unit, s.title])];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(inRows), 'VĂN BẢN ĐẾN');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(outRowsOf(S.outgoing)), 'VĂN BẢN ĐI');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(taskRows), 'CÔNG VIỆC');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(meetRows), 'LỊCH HỌP');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(staffRows), 'CÁN BỘ');
  const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
  saveFile(`qlvb-xuat-${todayStr()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b64);
}

function exportWeekXlsx() {
  const { from, to } = printRange();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(outRowsOf(weekRows(from, to))), 'SỔ VĂN BẢN ĐI');
  const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
  saveFile(`so-van-ban-di-${from}-${to}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b64);
}

function restoreJson(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { toast('File sao lưu không đọc được.', true); return; }
  if (!data || !Array.isArray(data.incoming) || !Array.isArray(data.tasks)) { toast('Đây không phải file sao lưu của ứng dụng.', true); return; }
  ask('Khôi phục sẽ THAY THẾ toàn bộ dữ liệu hiện có trên máy. Tiếp tục?', () => {
    S = Object.assign(blank(), data);
    lockSecret();
    persist();
    view = 'dash';
    render();
    toast('Đã khôi phục dữ liệu.');
  }, 'Khôi phục');
}

function openData() {
  const n = (k) => (S[k] || []).length;
  openDialog(`
    <h3>Dữ liệu &amp; sao lưu</h3>
    <p class="muted" style="margin:4px 0 0">Quản lý văn bản 2.2</p>
    <p class="muted">Dữ liệu được lưu ngay trên máy này. Nên xuất sao lưu định kỳ.</p>
    <p>Văn bản đến <b>${n('incoming')}</b> · Văn bản đi <b>${n('outgoing')}</b> · Văn bản mật <b>${n('secret')}</b> · Công việc <b>${n('tasks')}</b> · Lịch họp <b>${n('meetings')}</b> · Cán bộ <b>${n('staff')}</b></p>
    <div class="actions-col">
      <button data-act="settings">Cài đặt sổ, mật khẩu cấp số và sổ mật</button>
      <button data-act="importPick">Nhập từ file Excel (.xlsx) — gộp vào dữ liệu hiện có, bỏ qua dòng trùng</button>
      <button data-act="exportXlsx">Xuất ra Excel (.xlsx)</button>
      <button data-act="exportJson">Xuất sao lưu đầy đủ (.json)</button>
      <button data-act="restorePick">Khôi phục từ file sao lưu (.json) — thay thế dữ liệu</button>
      <button class="danger" data-act="wipe">Xóa toàn bộ dữ liệu trên máy</button>
    </div>`,
    `<button data-act="closeDlg">Đóng</button>`);
}

function pickFile(mode) {
  const inp = $('#fileIn');
  inp.dataset.mode = mode;
  inp.accept = mode === 'xlsx' ? '.xlsx,.xls' : '.json,application/json';
  inp.click();
}

function onFilePicked(input) {
  const file = input.files && input.files[0];
  const mode = input.dataset.mode;
  input.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      if (mode === 'xlsx') importWorkbook(reader.result);
      else restoreJson(String(reader.result));
    } catch (err) {
      console.error(err);
      toast('Không đọc được file: ' + (err && err.message ? err.message : err), true);
    }
  };
  reader.onerror = () => toast('Không mở được file.', true);
  if (mode === 'xlsx') reader.readAsArrayBuffer(file);
  else reader.readAsText(file, 'utf-8');
}

/* ================= Hành động & sự kiện ================= */
const ACT = {
  new: (ds) => openForm(ds.kind),
  newSecret: () => {
    if (!hasSecretPw()) { toast('Chưa đặt mật khẩu sổ mật: mở Dữ liệu → Cài đặt sổ.', true); return; }
    openForm('outgoing', null, { doMat: 'Mật' });
  },
  edit: (ds) => openForm(ds.kind, ds.id),
  view: (ds) => openDetail(ds.kind, ds.id),
  del: (ds) => removeRecord(ds.kind, ds.id),
  addTask: (ds) => openForm('tasks', null, { refKind: ds.kind === 'incoming' ? 'in' : 'out', refId: ds.id }),
  numEdit: (ds) => {
    if (!hasNumPw()) { toast('Chưa đặt mật khẩu cấp số: mở Dữ liệu → Cài đặt sổ.', true); return; }
    openDialog(`<h3>Sửa số văn bản đi</h3>
      <p class="lead">Số văn bản đã cấp chỉ sửa được khi nhập mật khẩu cấp số.</p>
      <label class="fld"><span>Mật khẩu cấp số</span><input type="password" id="pwNum" autocomplete="off"></label>`,
      `<button data-act="closeDlg">Hủy</button><button class="primary" data-act="confirmNumPw" data-id="${ds.id}">Xác nhận</button>`);
  },
  confirmNumPw: async (ds) => {
    const pw = ($('#pwNum') || {}).value || '';
    if (!(await checkNumPw(pw))) { toast('Mật khẩu cấp số không đúng.', true); return; }
    openForm('outgoing', ds.id, {}, '<div class="notice">Đã mở khóa sửa số. Ký hiệu sẽ tự ghép lại khi lưu.</div>', { numUnlocked: true });
  },
  closeDlg: () => { pendingYes = null; if (dlg.open) dlg.close(); },
  scan: (ds) => openScanChoice(ds.kind),
  scanCamera: (ds) => { scanKind = ds.kind; $('#camIn').click(); },
  scanFile: (ds) => { scanKind = ds.kind; $('#docIn').click(); },
  confirmYes: () => { const f = pendingYes; pendingYes = null; if (dlg.open) dlg.close(); if (f) f(); },
  chipAdd: (ds) => chipAdd(ds.list),
  chipDel: (ds) => chipDel(ds.list, ds.val),
  data: () => openData(),
  settings: () => openSettings(),
  saveSettings: () => saveSettings(),
  importPick: () => pickFile('xlsx'),
  restorePick: () => pickFile('json'),
  exportXlsx: () => exportXlsx(),
  exportJson: () => exportJson(),
  print: () => openPrint(),
  previewPrint: () => { const { from, to } = printRange(); $('#pPreview').innerHTML = printHTML(from, to); },
  doPrint: () => doPrint(),
  weekXlsx: () => exportWeekXlsx(),
  secretView: () => { view = 'secret'; render(); window.scrollTo(0, 0); },
  meetingsView: () => { view = 'meetings'; render(); window.scrollTo(0, 0); },
  tasksView: () => { view = 'tasks'; render(); window.scrollTo(0, 0); },
  unlock: async () => {
    const pw = ($('#mkMo') || {}).value || '';
    if (!(await unlockSecret(pw))) { toast('Mật khẩu sổ mật không đúng.', true); return; }
    await decryptCache();
    render();
    toast('Đã mở khóa sổ văn bản mật.');
  },
  lock: () => { lockSecret(); render(); toast('Đã khóa sổ văn bản mật.'); },
  wipe: () => ask('Xóa TOÀN BỘ dữ liệu trên máy này? Hãy xuất sao lưu trước khi xóa.', () => {
    S = blank(); lockSecret(); view = 'dash'; persist(); render(); toast('Đã xóa toàn bộ dữ liệu.');
  }, 'Xóa tất cả'),
};

document.addEventListener('click', (e) => {
  touch();
  const tab = e.target.closest('.tabbar [data-tab]');
  if (tab) { view = tab.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName !== 'BUTTON' && e.target.closest('select, input, textarea, label')) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset, el); }
});

document.addEventListener('keydown', touch);
document.addEventListener('input', (e) => {
  touch();
  const t = e.target;
  if (t.dataset && t.dataset.filter === 'q' && ui[view]) { ui[view].q = t.value; drawList(); }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'fileIn') { onFilePicked(t); return; }
  if (t.id === 'camIn' || t.id === 'docIn') {
    const f = t.files && t.files[0];
    t.value = '';
    if (f) runExtract(f, scanKind);
    return;
  }
  if (t.dataset && t.dataset.filter && ui[view]) { ui[view][t.dataset.filter] = t.value; drawList(); return; }
  if (t.dataset && t.dataset.change === 'taskStatus') setTaskStatus(t.dataset.id, t.value);
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'frm') { e.preventDefault(); submitForm(); }
});

// Nút Quay lại của Android: đóng hộp thoại, rồi về mục cha; ở Tổng quan thì mới thoát ứng dụng.
window.qlvbBack = () => {
  if (dlg.open) { pendingYes = null; dlg.close(); return true; }
  if (view !== 'dash') { view = TAB_OF[view] || 'dash'; render(); return true; }
  return false;
};

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && location.hostname !== 'appassets.androidplatform.net') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

render();
setTimeout(checkNhac, 800);
setInterval(checkNhac, 5 * 60 * 1000);
})();
