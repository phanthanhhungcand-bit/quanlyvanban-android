/* Trích xuất thông tin văn bản từ ảnh chụp (OCR), PDF và DOCX — chạy hoàn toàn offline. */
(() => {
'use strict';
const V = 'vendor/';
let ocrPromise = null;
let ocrProgress = () => {};

if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = V + 'pdfjs/pdf.worker.min.js';

function getOcr() {
  if (!ocrPromise) {
    ocrPromise = window.Tesseract.createWorker('vie', 1, {
      workerPath: V + 'tesseract/worker.min.js',
      corePath: V + 'tesseract/core/',
      langPath: V + 'tesseract/lang/',
      cacheMethod: 'none',
      // Dữ liệu ngôn ngữ đã giải nén sẵn (vie.traineddata): Android tự giải nén file .gz khi đóng APK nên không dùng gzip nữa.
      gzip: false,
      logger: (m) => { if (m.status === 'recognizing text') ocrProgress(Math.round(m.progress * 100)); },
    }).catch((e) => { ocrPromise = null; throw e; });
  }
  return ocrPromise;
}

// Chuyển sang ảnh xám, thu nhỏ cạnh lớn nhất còn tối đa 2200 px để OCR nhanh và đủ rõ.
function grayCanvas(source, sourceW, sourceH, maxSide = 2200) {
  const s = Math.min(1, maxSide / Math.max(sourceW, sourceH));
  const c = document.createElement('canvas');
  c.width = Math.round(sourceW * s);
  c.height = Math.round(sourceH * s);
  const ctx = c.getContext('2d');
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const im = ctx.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}

async function ocrCanvas(canvas, onStatus) {
  onStatus('Đang tải bộ nhận dạng chữ tiếng Việt (lần đầu có thể lâu)…');
  const worker = await getOcr();
  onStatus('Đang nhận dạng chữ…');
  ocrProgress = (p) => onStatus(`Đang nhận dạng chữ… ${p}%`);
  try {
    const { data } = await worker.recognize(canvas);
    return data.text || '';
  } finally {
    ocrProgress = () => {};
  }
}

async function imageText(file, onStatus) {
  onStatus('Đang đọc ảnh…');
  const bmp = await createImageBitmap(file);
  const canvas = grayCanvas(bmp, bmp.width, bmp.height);
  return ocrCanvas(canvas, onStatus);
}

// Ghép các mục chữ của PDF theo dòng (cùng toạ độ y) để giữ cấu trúc tiêu đề.
function pageLines(content) {
  const lines = [];
  let cur = '', lastY = null;
  for (const it of content.items) {
    const y = it.transform ? it.transform[5] : null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
      lines.push(cur); cur = '';
    }
    cur += (cur && !cur.endsWith(' ') ? ' ' : '') + it.str;
    if (it.hasEOL) { lines.push(cur); cur = ''; lastY = null; } else lastY = y;
  }
  if (cur) lines.push(cur);
  return lines.map((l) => l.trim()).filter(Boolean);
}

async function pdfText(file, onStatus) {
  onStatus('Đang đọc PDF…');
  const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = Math.min(pdf.numPages, 5);
  let text = '';
  for (let i = 1; i <= pages; i++) {
    const page = await pdf.getPage(i);
    text += pageLines(await page.getTextContent()).join('\n') + '\n';
  }
  if (text.replace(/\s/g, '').length >= 40) return text;
  // PDF là ảnh scan (không có lớp chữ): dựng ảnh trang đầu rồi OCR.
  onStatus('PDF là bản scan, đang chuẩn bị nhận dạng…');
  const page = await pdf.getPage(1);
  const vp = page.getViewport({ scale: 2.2 });
  const raw = document.createElement('canvas');
  raw.width = Math.round(vp.width);
  raw.height = Math.round(vp.height);
  await page.render({ canvasContext: raw.getContext('2d'), viewport: vp }).promise;
  return ocrCanvas(grayCanvas(raw, raw.width, raw.height), onStatus);
}

async function docxText(file, onStatus) {
  onStatus('Đang đọc DOCX…');
  const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return r.value || '';
}

async function extractText(file, onStatus = () => {}) {
  const name = (file.name || '').toLowerCase();
  const type = file.type || '';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return pdfText(file, onStatus);
  if (name.endsWith('.docx') || type.includes('wordprocessingml')) return docxText(file, onStatus);
  if (type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|heic|heif)$/.test(name)) return imageText(file, onStatus);
  throw new Error('định dạng không hỗ trợ (chỉ ảnh, PDF hoặc DOCX)');
}

/* ================= Phân tích nội dung văn bản hành chính ================= */
const MONTH_NUM = (m) => Number(m);
const valid = (y, m, d) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const MOTTO = /CỘNG HÒA|CONG HOA|ĐỘC LẬP|DOC LAP|TỰ DO|TU DO|HẠNH PHÚC|HANH PHUC/i;
const NOT_ORG = /QUYẾT ĐỊNH|QUYET DINH|THÔNG BÁO|THONG BAO|BÁO CÁO|BAO CAO|CÔNG VĂN|CONG VAN|TỜ TRÌNH|KẾ HOẠCH|GIẤY MỜI/i;
const ORG_HINT = /ỦY BAN|UBND|CÔNG AN|BỘ |SỞ |PHÒNG|TRUNG TÂM|BAN |VĂN PHÒNG|CHI CỤC|TRƯỜNG|CÔNG TY|ĐẢNG ỦY|UBMTTQ|CỤC /i;
const isUpper = (l) => /[A-ZÀ-ỸĐ]/.test(l) && !/[a-zà-ỹđ]/.test(l);

function parseDoc(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  const lines = text.split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = { soKyHieu: '', ngayVB: '', coQuanGui: '', trichYeu: '', loai: '', mucDo: 'Thường', doMat: 'Thường', thieu: [] };

  // 1. Số / ký hiệu (dòng bắt đầu bằng "Số:", chấp nhận OCR đọc sai dấu)
  const sIdx = lines.findIndex((l) => /^\W{0,3}S\S{0,2}\s*[:.]/i.test(l));
  const sTok = (s) => {
    const m = s && s.match(/(\d{1,6}\s*\/\s*[A-Za-zÀ-ỹĐđ0-9][A-Za-zÀ-ỹĐđ0-9\-\.]*)/);
    return m ? m[1].replace(/\s+/g, '') : '';
  };
  out.soKyHieu = sTok(sIdx >= 0 ? lines[sIdx] : '') || sTok(lines.join(' '));

  // 2. Ngày ban hành: "Hải Hưng, ngày 18 tháng 12 năm 2026" hoặc dd/mm/yyyy
  const flat = lines.join(' ');
  // Chấp nhận cả khi OCR làm sai dấu, miễn là có đủ mẫu "ngày D tháng M năm YYYY" (ngày có thể đứng sau dấu phẩy hoặc bị dính)
  let m = flat.match(/(\d{1,2})\s*[^\d\s]{0,4}\s*th\S{1,3}ng\s*(\d{1,2})\s*n\S{1,3}m\s*(\d{4})/i);
  if (m && valid(+m[3], MONTH_NUM(m[2]), +m[1])) out.ngayVB = ymd(+m[3], MONTH_NUM(m[2]), +m[1]);
  if (!out.ngayVB) {
    m = flat.match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(20\d{2})/);
    if (m && valid(+m[3], +m[2], +m[1])) out.ngayVB = ymd(+m[3], +m[2], +m[1]);
  }
  // Đọc được ngày và tháng nhưng mất năm (OCR cắt): không đoán năm, chỉ ghi chú để người dùng điền.
  if (!out.ngayVB) {
    m = flat.match(/ng\S{0,3}y\s*(\d{1,2})\s*th\S{1,3}ng\s*(\d{1,2})/i);
    if (m) out.ghiChuNgay = `đọc được "ngày ${m[1]} tháng ${m[2]}" nhưng thiếu năm`;
  }

  // 3. Cơ quan ban hành: dòng viết hoa hoặc có từ khóa tổ chức, nằm trong phần đầu trang (trước dòng "Số:")
  const head = lines.slice(0, sIdx > 0 ? sIdx : Math.min(12, lines.length));
  const cands = head.filter((l) => l.length >= 3 && !MOTTO.test(l) && !NOT_ORG.test(l) && !/[:]/.test(l)
    && (isUpper(l) || ORG_HINT.test(l)));
  out.coQuanGui = cands.length ? cands[cands.length - 1].replace(/[.,;:]+$/, '') : '';

  // 4. Trích yếu: dòng "V/v ..." hoặc "Về việc ...", nối thêm một dòng nếu nội dung bị xuống dòng
  const vIdx = lines.findIndex((l) => /^\W{0,3}(V\s*\/\s*v|Vv|VV|Về việc|VỀ VIỆC)/i.test(l));
  if (vIdx >= 0) {
    let t = lines[vIdx].replace(/^\W{0,3}(V\s*\/\s*v|Vv|VV|Về việc|VỀ VIỆC)\s*[:.\-–]?\s*/i, '');
    const next = lines[vIdx + 1];
    if (t.length < 80 && next && next.length < 160 && !/^(Kính|Nơi nhận|.*ngày\s*\d)/i.test(next)) t = (t + ' ' + next).trim();
    out.trichYeu = t.replace(/[.;]+$/, '').trim();
  }

  // 5. Loại văn bản và mức độ (đọc phần đầu trang)
  const top = lines.slice(0, 15).join(' ').toUpperCase();
  if (/QUYẾT ĐỊNH|QUYET DINH/.test(top)) out.loai = 'Quyết định';
  else if (/THÔNG BÁO|THONG BAO/.test(top)) out.loai = 'Thông báo';
  else if (/BÁO CÁO|BAO CAO/.test(top)) out.loai = 'Báo cáo';
  else if (/CÔNG VĂN|CONG VAN|V\/V/.test(top) || out.soKyHieu) out.loai = 'Công văn';
  if (/HỎA TỐC|HOA TOC/.test(top)) out.mucDo = 'Hỏa tốc';
  else if (/THƯỢNG KHẨN|\bKH\S{1,2}N\b/.test(top)) out.mucDo = 'Khẩn';

  // 6. Độ mật: dấu MẬT thường ghi thành dòng riêng ở góc trên bên phải. Chỉ xét 8 dòng đầu để tránh nhầm với "bảo mật" trong nội dung.
  const head8 = lines.slice(0, 8).map((l) => l.toUpperCase());
  const hasLine = (re) => head8.some((l) => re.test(l));
  if (hasLine(/TUY(Ệ|E)T\s*M(Ậ|A)T/)) out.doMat = 'Tuyệt mật';
  else if (hasLine(/T(Ố|O)I\s*M(Ậ|A)T/)) out.doMat = 'Tối mật';
  else if (hasLine(/^\W{0,3}M(Ậ|A)T\W{0,3}$/)) out.doMat = 'Mật';

  if (!out.soKyHieu) out.thieu.push('số/ký hiệu');
  if (!out.ngayVB) out.thieu.push(out.ghiChuNgay ? 'năm ban hành (' + out.ghiChuNgay + ')' : 'ngày ban hành');
  if (!out.coQuanGui) out.thieu.push('cơ quan ban hành');
  if (!out.trichYeu) out.thieu.push('trích yếu');
  return out;
}

window.Extract = { extractText, parseDoc };
})();
