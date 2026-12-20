// 《百億品牌成交技術：12 堂行銷實戰課》：把講義 02_章節/*.md 與圖 03_視覺/ 產生成官網教室（CFG.intro 有值時另產介紹頁）。
// 用法（在網站根目錄）：node tools/integrate-marketing.mjs [課程資料夾] [--no-images] [--gate=free|login|paid]
//   課程資料夾：含 02_章節/ 與 03_視覺/ 的那一夾（預設是 指揮部/AI群/outbox/提案/2026-12-14_百億行銷課）。
//   --no-images：圖沒換時不重轉圖，只重產頁面。
//   --gate=：只在測試時臨時覆寫門禁；正式值改下面 CFG.gate。
// 講義改了（法遵改字、加案例）就重跑一次；每次都先刪掉 <教室>/ 的頁面再全部重產，不留舊檔。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

/* ===== 設定：老闆定案後只改這一段，再重跑 ===== */
const CFG = {
  name: '百億品牌成交技術：12 堂行銷實戰課', // 課名（不含書名號），教室首頁標題、介紹頁、確認窗、門禁字卡用這個
  short: '百億品牌成交技術',         // 短名：麵包屑、分頁標題這類窄的地方
  price: null,                      // 數字＝NT$ 價格（例 3600）；null＝顯示「即將開放」
  gate: 'login',                    // 'free'＝免登入打開就看（分享網址用）；'login'＝登入就能看；'paid'＝買了才能看
  courseId: 'marketing-basic',      // 課程代號：結帳、開通紀錄、確認窗紀錄都用這個
  paidAlso: [],                     // gate='paid' 時另外算數的課（例 'bundle-all'）
  out: 'marketing',                 // 教室資料夾
  intro: null,                      // 介紹頁檔名（例 'course-marketing.html'）；null＝不產介紹頁，教室首頁就是入口
  // 教室首頁那一行「這是哪門課的線上教材」；null＝不放
  from: { text: '這是周信廷老師「百億成交技術」課程的線上教材。', link: '/course-pro-sales.html', linkText: '看百億成交技術課程 →' },
  // 每章影片：Vimeo 數字 ID 或網址（不公開影片要帶 ?h= 雜湊，例 'https://vimeo.com/123456789/abcdef1234'）；空字串＝顯示「影片上傳中」
  // 對照 G:/00_檔案總倉庫/影片剪輯/百億行銷課_成品/Vimeo上傳紀錄.md（Embed only，只允許 skybraining.com 嵌入）
  videos: { '01': '1255250243', '02': '1255250241', '03': '1255250240', '04': '1255251504', '05': '1255251503', '06': '1255251505',
    '07': '1255252457', '08': '1255252458', '09': '1255252459', '10': '1255253384', '11': '1255253387', '12': '1255253386' },
};
// 兩條學習路線（產品研發 01_行銷方法清單.md 的甲、乙組合，數字是章節檔編號）
const TRACKS = [
  { key: 'a', tag: '甲', name: '從零到成交', chapters: [1, 2, 3, 4, 5, 6, 7, 8],
    who: '你自己開店、接案或當業務，想把「怎麼賣」從頭到尾理一遍。',
    flow: '先想清楚你是誰、客人痛什麼，再把好處講清楚、開口報價、走完成交，最後放到網路上。' },
  { key: 'b', tag: '乙', name: '網路行銷為主', chapters: [1, 2, 8, 9, 10, 3, 11, 12],
    who: '你有在發文、拍片，想讓網路上的陌生人自己找上門。',
    flow: '先定方向，看懂整條線上路徑，用內容和短影音引流，用名單培養，最後用漏斗數字回頭修。' },
];
/* ===== 設定到這裡 ===== */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const opt = (k) => { const a = ARGS.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : null; };
const NO_IMAGES = ARGS.includes('--no-images');
const GATE = opt('gate') || CFG.gate;
if (!['free', 'login', 'paid'].includes(GATE)) fail('gate 只能是 free、login 或 paid');
const FREE = GATE === 'free';
const SRC = ARGS.find((a) => !a.startsWith('--')) || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/outbox/提案/2026-12-14_百億行銷課';
const MD_DIR = path.join(SRC, '02_章節'), IMG_DIR = path.join(SRC, '03_視覺');
if (!fs.existsSync(MD_DIR) || !fs.existsSync(IMG_DIR)) fail('課程資料夾要有 02_章節/ 與 03_視覺/：' + SRC);
if (!/^[a-z0-9-]+$/.test(CFG.out) || !/^[a-z0-9-]+$/.test(CFG.courseId)) fail('out、courseId 只能用小寫英文、數字、連字號');
const OUT = path.join(ROOT, CFG.out);
const NAME = CFG.name, SHORT = CFG.short || CFG.name, BOOK = '《' + NAME + '》';
if (CFG.intro && !/^[a-z0-9-]+\.html$/.test(CFG.intro)) fail('intro 要是 xxx.html 或 null');
const vimeo = (v) => {
  const s = String(v || '').trim(); if (!s) return null;
  const id = (s.match(/(?:^|\/)(\d{6,})(?:$|[/?#])/) || [])[1]; if (!id) return 'bad';
  const h = (s.match(/[?&]h=([0-9a-f]+)/i) || s.match(/vimeo\.com\/\d+\/([0-9a-f]+)/i) || [])[1];
  return 'https://player.vimeo.com/video/' + id + '?' + (h ? 'h=' + h + '&amp;' : '') + 'title=0&amp;byline=0&amp;portrait=0';
};
for (const [k, v] of Object.entries(CFG.videos || {})) if (vimeo(v) === 'bad') fail(`videos['${k}'] 看不出 Vimeo 影片 ID：${v}`);
const PRICE = CFG.price ? 'NT$' + Number(CFG.price).toLocaleString('en-US') : null;
const HOME = '/' + CFG.out + '/index.html';
const IMGB = '/' + CFG.out + '/images';  // 教室一律用絕對路徑：/marketing/ 與 /marketing 兩種網址都要載得到
const LOGIN_NEXT = '/login.html?next=' + encodeURIComponent(HOME);
const SITE = 'https://skybraining.com';
const P = 'skybraining-marketing';

function fail(m) { console.error('失敗：' + m); process.exit(1); }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s).replace(/\*\*/g, '').replace(/<br\s*\/?>/g, ' ').trim();
function between(s, a, b, label) {
  const i = s.indexOf(a); if (i < 0) fail('找不到 ' + label);
  const j = s.indexOf(b, i + a.length); if (j < 0) fail('找不到 ' + label + ' 結尾');
  return s.slice(i, j + b.length);
}

/* ---------- 共用片段：從既有頁原樣取 ---------- */
const watch = fs.readFileSync(path.join(ROOT, 'watch.html'), 'utf8').replace(/\r\n/g, '\n');
const intro0 = fs.readFileSync(path.join(ROOT, 'course-brain-training-basic.html'), 'utf8').replace(/\r\n/g, '\n');
const GA_HEAD = between(intro0, '<!-- Google tag (gtag.js) -->', "gtag('config', 'G-22EQNGV8C4');\n</script>", 'GA4');
const LINE_INAPP = between(intro0, '<script>(function(){try{var u=navigator.userAgent', '</script>', 'LINE 內建瀏覽器轉外開');
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@300;400;500;700;900&family=Baloo+2:wght@500;600;700;800&display=swap" rel="stylesheet">';
const ICONS = '<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">\n<link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">';
// 教室頁尾：同《腦力極限-初階課》教室，取 watch.html
const FOOT_CSS = between(watch, '  /* ── 社群追蹤按鈕（頁尾）── */', '.sb-social{padding:0 14px 20px;}}', '頁尾 CSS').replace(/^ {2}/gm, '');
const FOOT_HTML = between(watch, '<div class="sb-social sb-alone">', '© 2021 強腦力 SkyBraining LLC・skybraining.com・Sky強腦力media</div>', '頁尾 HTML');
const FOOT_JS = between(watch, '<script>\n/* 社群按鈕點擊 → GA4', '</script>', '頁尾 GA 腳本');
// 介紹頁：版型、導覽、頁尾、公告取《腦力極限-初階課》介紹頁
const I_CSS = between(intro0, '<style>\n  :root{', '</style>', '介紹頁 CSS');
const I_NAV = between(intro0, '<nav>\n<div class="nav-in">', '</nav>', '介紹頁導覽');
const I_FOOT = between(intro0, '<footer>', '</footer>', '介紹頁頁尾');
const I_FAB = between(intro0, '<a class="line-fab"', '</a>', 'LINE 浮動鈕');
const I_REVEAL = between(intro0, '<script>\n  const io=new IntersectionObserver', '</script>', 'reveal 腳本');
const I_SOCIAL = between(intro0, '<script>\n/* 社群按鈕點擊 → GA4', '</script>', '社群 GA 腳本');
const I_MENU = between(intro0, '<script>\n/* 導覽三條線選單 */', '</script>', '選單腳本');
const I_ANN = between(intro0, '<!-- SB-ANN:START', '<!-- SB-ANN:END -->', '網站公告');

/* ---------- 讀講義 ---------- */
const imgFiles = fs.readdirSync(IMG_DIR);
const chapters = fs.readdirSync(MD_DIR).filter((f) => /^\d{2}_.+\.md$/.test(f)).sort().map((f) => {
  const no = parseInt(f, 10);
  const md = fs.readFileSync(path.join(MD_DIR, f), 'utf8').replace(/\r\n/g, '\n');
  const nn = String(no).padStart(2, '0');
  const dia = imgFiles.find((x) => new RegExp(`^${P}-${nn}-(.+)-diagram-zh\\.jpg$`).test(x));
  if (!dia) fail(`第 ${no} 章找不到圖解 ${P}-${nn}-*-diagram-zh.jpg`);
  const slug = dia.match(/^skybraining-marketing-\d{2}-(.+)-diagram-zh\.jpg$/)[1];
  const scene = `${P}-${nn}-${slug}-scene-framed.jpg`;
  if (!imgFiles.includes(scene)) fail(`第 ${no} 章找不到情境圖 ${scene}`);
  const h1 = md.match(/^# 第\s*(\d+)\s*章[\s\u3000]+(.+?)：(.+)$/m);
  if (!h1 || parseInt(h1[1], 10) !== no) fail(`${f} 第一行要是「# 第 ${no} 章　標題：副標」`);
  return { no, nn, key: 'ch' + nn, file: f, md, slug, dia, scene, title: h1[2].trim(), sub: h1[3].trim(),
    fileName: `${nn}-${slug}.html`, page: `/${CFG.out}/${nn}-${slug}.html`, diaName: `${P}-${nn}-${slug}-diagram.webp`, sceneName: `${P}-${nn}-${slug}-scene.webp` };
});
if (chapters.length !== 12) fail('預期 12 章，實際 ' + chapters.length);
chapters.forEach((c, i) => { if (c.no !== i + 1) fail('章節編號要連續 1～12，缺第 ' + (i + 1) + ' 章'); });
const byNo = (n) => chapters[n - 1];
const all = new Set(TRACKS.flatMap((t) => t.chapters));
if (all.size !== 12) fail('甲乙兩條路線合起來要剛好涵蓋 12 章');

/* ---------- Markdown → HTML（只支援講義用到的語法） ---------- */
function inline(s) {
  let h = esc(s.trim()).replace(/&lt;br\s*\/?&gt;/g, '<br>');
  h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/https?:\/\/[^\s<>"）」，、]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\//, '')}</a>`);
  return h;
}
function splitRow(r) { return r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim()); }
function tokenize(lines) {
  const t = [];
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]; let m;
    if (/^\s*$/.test(L)) { t.push({ k: 'blank' }); continue; }
    if (/^-{3,}\s*$/.test(L)) continue;
    if ((m = L.match(/^(#{1,4})\s+(.*)$/))) { t.push({ k: 'h', lv: m[1].length, text: m[2].trim() }); continue; }
    if (/^\s*\|/.test(L)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
      i--;
      const body = rows.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
      t.push({ k: 'table', ind: 0, head: body[0], rows: body.slice(1) });
      continue;
    }
    if ((m = L.match(/^(\s*)>\s?(.*)$/))) {
      const prev = t[t.length - 1];
      if (prev && prev.k === 'quote' && prev.ind === m[1].length) prev.lines.push(m[2]);
      else t.push({ k: 'quote', ind: m[1].length, lines: [m[2]] });
      continue;
    }
    if ((m = L.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/))) { t.push({ k: 'li', ind: m[1].length, ord: /\d/.test(m[2]), num: parseInt(m[2], 10) || 1, text: m[3] }); continue; }
    if ((m = L.match(/^(\s+)(\S.*)$/))) { t.push({ k: 'cont', ind: m[1].length, text: m[2] }); continue; }
    t.push({ k: 'p', text: L.trim() });
  }
  return t;
}
// 清單中間夾一張表或引言、後面又接著同一份清單時，表跟引言算在上一個項目裡（講義第 3、5 章有這種寫法）
function build(tokens) {
  const root = []; const stack = [];
  const cont = () => (stack.length ? stack[stack.length - 1].item.children : root);
  const nextContinues = (j) => {
    let n = j + 1; while (n < tokens.length && tokens[n].k === 'blank') n++;
    const tk = tokens[n]; if (!tk || tk.k !== 'li' || !stack.length) return false;
    return tk.ind > 0 || (tk.ind === stack[0].ind && tk.ord === stack[0].list.ord);
  };
  tokens.forEach((tk, j) => {
    if (tk.k === 'blank') return;
    if (tk.k === 'li') {
      while (stack.length && tk.ind < stack[stack.length - 1].ind) stack.pop();
      const top = stack[stack.length - 1];
      const item = { text: tk.text, children: [] };
      if (top && tk.ind === top.ind && top.list.ord === tk.ord) { top.list.items.push(item); top.item = item; return; }
      if (top && tk.ind === top.ind) stack.pop();
      const list = { type: 'list', ord: tk.ord, start: tk.num, items: [item] };
      cont().push(list); stack.push({ ind: tk.ind, list, item });
      return;
    }
    if (tk.k === 'cont') { (stack.length ? cont() : root).push({ type: stack.length ? 'line' : 'p', text: tk.text }); return; }
    const node = tk.k === 'table' ? { type: 'table', head: tk.head, rows: tk.rows }
      : tk.k === 'quote' ? { type: 'quote', lines: tk.lines }
      : tk.k === 'h' ? { type: 'h', lv: tk.lv, text: tk.text } : { type: 'p', text: tk.text };
    if ((tk.k === 'table' || tk.k === 'quote') && stack.length && (tk.ind > 0 || nextContinues(j))) { cont().push(node); return; }
    stack.length = 0; root.push(node);
  });
  return root;
}
function tableHtml(n) {
  const head = n.head.map((h) => `<th scope="col">${inline(h)}</th>`).join('');
  const rows = n.rows.map((r) => '<tr>' + n.head.map((h, i) => `<td data-label="${esc(plain(h))}">${inline(r[i] || '')}</td>`).join('') + '</tr>').join('\n');
  return `<div class="tbl"><table><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table></div>`;
}
function render(nodes, ctx, depth = 0) {
  return nodes.map((n) => {
    if (n.type === 'p') return `<p>${inline(n.text)}</p>`;
    if (n.type === 'line') return `<br>${inline(n.text)}`;
    if (n.type === 'h') return `<h${n.lv}>${inline(n.text)}</h${n.lv}>`;
    if (n.type === 'quote') return `<blockquote>${n.lines.map(inline).join('<br>')}</blockquote>`;
    if (n.type === 'table') return tableHtml(n);
    const tag = n.ord ? 'ol' : 'ul';
    const start = n.ord && n.start !== 1 ? ` start="${n.start}"` : '';
    return `<${tag}${start}>` + n.items.map((it) => {
      let field = '';
      if (ctx && ctx.reflect && depth === 0 && n.ord) {
        const id = `${ctx.ch.key}-r${++ctx.n}`;
        field = `<label class="sr" for="${id}">你的答案（第 ${ctx.n} 題）</label><textarea id="${id}" data-ans rows="3" placeholder="寫下你的答案"></textarea>`;
      }
      return `<li>${inline(it.text)}${render(it.children, ctx, depth + 1)}${field}</li>`;
    }).join('') + `</${tag}>`;
  }).join('\n');
}

/* ---------- 一章：拆段、排版 ---------- */
const SEC = [
  { k: 'theory', w: '理論', c: 's-theory' }, { k: 'case', w: '案例', c: 's-case' }, { k: 'review', w: '檢討', c: 's-review' },
  { k: 'reflect', w: '反思', c: 's-reflect' }, { k: 'example', w: '舉例', c: 's-example' },
];
const cleanH = (s) => s.replace(/（[^）]*\d+\s*分[^）]*）/g, '').trim();
function splitBy(lines, re) {
  const parts = [{ head: null, lines: [] }];
  for (const L of lines) { const m = L.match(re); if (m) parts.push({ head: m[1].trim(), lines: [] }); else parts[parts.length - 1].lines.push(L); }
  return parts;
}
function formHtml(ch, sub) {
  const tks = tokenize(sub.lines).filter((t) => t.k !== 'blank');
  let out = '', x = 0;
  for (const t of tks) {
    if (t.k === 'table') {
      const two = t.head.length === 2;
      out += '<div class="form">' + t.rows.map((r, ri) => {
        if (two) {
          const id = `${ch.key}-t${ri + 1}`, ph = (r[1] || '').replace(/<br\s*\/?>/g, '\n');
          return `<div class="fq"><label for="${id}">${inline(r[0])}</label>${ph ? `<p class="fhint">${inline(r[1])}</p>` : ''}<textarea id="${id}" data-ans rows="3" placeholder="寫下你的答案"></textarea></div>`;
        }
        const cells = t.head.slice(1).map((h, ci) => {
          const id = `${ch.key}-t${ri + 1}-${ci + 2}`;
          return `<div class="fc"><label for="${id}">${inline(h)}</label><textarea id="${id}" data-ans rows="2" placeholder="${esc((r[ci + 1] || '').replace(/<br\s*\/?>/g, '\n') || '寫下你的答案')}"></textarea></div>`;
        }).join('');
        return `<fieldset class="frow"><legend><span class="fk">${inline(t.head[0])}</span>${inline(r[0])}</legend><div class="fcells">${cells}</div></fieldset>`;
      }).join('') + '</div>';
    } else if (t.k === 'li' && t.ind === 0) {
      const id = `${ch.key}-x${++x}`;
      out += `<div class="fq"><label for="${id}">${inline(t.text)}</label><textarea id="${id}" data-ans rows="3" placeholder="寫下你的答案"></textarea></div>`;
    } else if (t.k === 'p') out += `<p>${inline(t.text)}</p>`;
    else if (t.k === 'quote') out += `<blockquote>${t.lines.map(inline).join('<br>')}</blockquote>`;
    else fail(`${ch.file} 作答表裡有不認得的寫法：${JSON.stringify(t).slice(0, 80)}`);
  }
  return out + '<p class="ans-status" aria-live="polite">你寫的答案會自動存在這台裝置的瀏覽器</p>';
}
function chapterBody(ch) {
  const lines = ch.md.split('\n');
  const hr = lines.indexOf('---');
  if (hr < 0) fail(ch.file + ' 開頭資訊後面要有一行 ---');
  // 開頭資訊只留「這章學完…」那一句，單號、時間、適用不上網站
  const goal = lines.slice(1, hr).map((l) => l.match(/^- (這章學完.*)$/)).filter(Boolean).map((m) => m[1])[0] || '';
  const secs = splitBy(lines.slice(hr + 1), /^## (.+)$/).slice(1);
  const found = {}; let sources = null;
  for (const s of secs) {
    if (/來源/.test(s.head) && !SEC.some((x) => s.head.includes('、' + x.w))) { sources = s; continue; }
    const d = SEC.find((x) => new RegExp('^[一二三四五]、' + x.w).test(s.head));
    if (!d) fail(`${ch.file} 有不認得的大段：## ${s.head}`);
    found[d.k] = s;
  }
  for (const d of SEC) if (!found[d.k]) fail(`${ch.file} 缺「${d.w}」這一段`);
  if (!sources) fail(ch.file + ' 缺本章來源');
  let html = '', usedDia = false;
  for (const d of SEC) {
    const s = found[d.k];
    const subs = splitBy(s.lines, /^### (.+)$/);
    let inner = '';
    if (d.k === 'example') inner += `<figure class="fig scene"><img src="${IMGB}/1280/${ch.sceneName}" srcset="${IMGB}/640/${ch.sceneName} 640w, ${IMGB}/1280/${ch.sceneName} 1280w" sizes="(max-width:820px) 100vw, 780px" width="1280" height="720" alt="第 ${ch.no} 章 ${esc(ch.title)} 舉例情境圖" loading="lazy" decoding="async"></figure>`;
    const ctx = d.k === 'reflect' ? { reflect: true, ch, n: 0 } : null;
    for (const sub of subs) {
      const h = sub.head;
      if (h && /^給講師/.test(h)) continue;   // 講師引導是實體課用的，線上教室不放
      if (h && /^圖解建議/.test(h)) {
        usedDia = true;
        inner += `<figure class="fig"><a href="${IMGB}/1280/${ch.diaName}" target="_blank" rel="noopener" aria-label="放大看第 ${ch.no} 章圖解"><img src="${IMGB}/1280/${ch.diaName}" srcset="${IMGB}/640/${ch.diaName} 640w, ${IMGB}/1280/${ch.diaName} 1280w" sizes="(max-width:820px) 100vw, 780px" width="1280" height="720" alt="第 ${ch.no} 章 ${esc(ch.title)} 理論圖解" loading="lazy" decoding="async"></a><figcaption>圖解：${esc(ch.title)}（點圖放大）</figcaption></figure>`;
        continue;
      }
      if (h && /^作答表/.test(h)) { inner += `<h3>作答表</h3>` + formHtml(ch, sub); continue; }
      if (h && /^參考答案/.test(h)) {
        inner += `<details class="ans"><summary><span>看${inline(h)}</span></summary><div class="ans-b">${render(build(tokenize(sub.lines)))}</div></details>`;
        continue;
      }
      inner += (h ? `<h3>${inline(cleanH(h))}</h3>` : '') + render(build(tokenize(sub.lines)), ctx);
    }
    const title = cleanH(s.head).replace(/^([一二三四五])、/, '<span class="sno">$1</span>');
    html += `<section class="sec ${d.c}" id="${d.k}"><h2>${title}</h2>${inner}</section>\n`;
  }
  if (!usedDia) fail(ch.file + ' 理論段沒有「### 圖解建議」，圖解放不進去');
  const srcHtml = render(build(tokenize(sources.lines)));
  html += `<section class="sec s-src" id="sources"><h2>${esc(cleanH(sources.head).replace(/（.*）$/, ''))}</h2>${srcHtml}</section>\n`;
  return { goal, html };
}

/* ---------- 圖：原圖 → webp ---------- */
const require = createRequire(import.meta.url);
async function images() {
  const sharp = require(process.env.SHARP_PATH || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/專案/線上課_六主題/tools/node_modules/sharp');
  const made = [];
  for (const w of [1280, 640]) fs.mkdirSync(path.join(OUT, 'images', String(w)), { recursive: true });
  for (const ch of chapters) {
    for (const [src, name] of [[ch.dia, ch.diaName], [ch.scene, ch.sceneName]]) {
      for (const w of [1280, 640]) {
        await sharp(path.join(IMG_DIR, src)).resize(w, Math.round(w * 9 / 16), { fit: 'cover' }).webp({ quality: w === 1280 ? 80 : 78 }).toFile(path.join(OUT, 'images', String(w), name));
        made.push(`${CFG.out}/images/${w}/${name}`);
      }
    }
  }
  // 介紹頁首屏與分享圖：用第 12 章、第 1 章沒有外框的情境原圖
  const raw = (nn, slug) => imgFiles.find((x) => new RegExp(`^${P}-${nn}-${slug}-scene\\.(png|jpe?g)$`).test(x));
  const heroSrc = raw('12', byNo(12).slug), ogSrc = raw('01', byNo(1).slug);
  if (!heroSrc || !ogSrc) fail('找不到第 12 章或第 1 章沒有外框的情境原圖（*-scene.png／jpeg）');
  await sharp(path.join(IMG_DIR, ogSrc)).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(ROOT, `${P}-og.jpg`));
  made.push(`${P}-og.jpg`);
  if (!CFG.intro) return made;
  const hero = path.join(IMG_DIR, heroSrc);
  await sharp(hero).resize(1600, 900, { fit: 'cover' }).webp({ quality: 80 }).toFile(path.join(ROOT, `${P}-hero.webp`));
  await sharp(hero).resize(960, 540, { fit: 'cover' }).webp({ quality: 80 }).toFile(path.join(ROOT, `${P}-hero-960.webp`));
  const m = await sharp(hero).metadata();
  const x = Math.round(m.width * 0.45), wd = m.width - x, ht = Math.round(wd / 2);
  await sharp(hero).extract({ left: x, top: Math.round((m.height - ht) / 2), width: wd, height: ht }).resize(800, 400).webp({ quality: 80 }).toFile(path.join(ROOT, `${P}-hero-m.webp`));
  made.push(`${P}-hero.webp`, `${P}-hero-960.webp`, `${P}-hero-m.webp`);
  return made;
}

/* ---------- 教室：門禁與確認窗 ---------- */
const GATE_CSS = `.sbx-out{margin-left:auto;flex:none;font-size:14px;color:var(--ink-soft);text-decoration:none;font-weight:500;min-height:44px;display:inline-flex;align-items:center;}
.sbx-out:hover{color:var(--indigo);}
.sbx-gate{max-width:560px;margin:40px auto 70px;padding:0 18px;}
.sbx-state{padding:70px 0;text-align:center;color:var(--ink-soft);font-size:16px;}
.sbx-spin{width:34px;height:34px;border:3px solid var(--hair);border-top-color:var(--orange);border-radius:50%;margin:0 auto 16px;animation:sbxsp 1s linear infinite;}
@keyframes sbxsp{to{transform:rotate(360deg);}}
.sbx-lock{background:#fff;border:1px solid var(--hair);border-radius:24px;box-shadow:var(--sh-md);padding:40px 30px;text-align:center;}
.sbx-lock .ic{width:70px;height:70px;border-radius:20px;background:var(--paper-2);display:grid;place-items:center;font-size:32px;margin:0 auto 18px;}
.sbx-lock h2{font-family:var(--round);font-weight:800;font-size:23px;color:var(--indigo);margin-bottom:10px;}
.sbx-lock p{color:var(--ink-soft);font-size:15.5px;margin-bottom:24px;}
.sbx-btns{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;}
.sbx-btn{font-family:var(--round);font-weight:700;font-size:15px;padding:13px 26px;border-radius:40px;display:inline-flex;align-items:center;text-decoration:none;}
.sbx-btn.main{color:#fff;background:linear-gradient(135deg,#16B0A8,#0d8a83);box-shadow:0 12px 28px rgba(22,176,168,.32);}
.sbx-btn.ghost{background:var(--paper-2);color:var(--indigo);}
.sbx-test{position:fixed;left:10px;bottom:10px;z-index:99;background:#b3261e;color:#fff;font-size:12px;padding:4px 10px;border-radius:8px;}
.cf-ov{position:fixed;inset:0;z-index:9995;background:rgba(21,23,49,.55);display:flex;align-items:center;justify-content:center;padding:20px;animation:cfIn .2s ease;}
.cf-box{width:min(420px,100%);background:var(--paper);border-radius:24px;padding:34px 24px 22px;text-align:center;box-shadow:0 24px 60px rgba(21,23,49,.3);border-top:6px solid var(--orange);}
.cf-ch{font-size:14px;color:var(--ink-soft);margin:0 0 6px;overflow-wrap:anywhere;}
.cf-t{font-family:var(--round);font-weight:800;font-size:clamp(28px,7.4vw,36px);line-height:1.3;color:var(--indigo);margin:0 0 6px;}
.cf-note{font-size:13.5px;line-height:1.6;color:var(--ink-soft);margin:0 0 20px;}
.cf-btns{display:flex;flex-direction:column;gap:8px;}
.cf-go{min-height:56px;font-family:var(--round);font-weight:800;font-size:19px;color:#fff;background:linear-gradient(135deg,#FFB020,#FF8A3D);border:0;border-radius:40px;cursor:pointer;box-shadow:0 12px 28px rgba(255,138,61,.32);}
.cf-no{min-height:48px;font-family:var(--sans);font-weight:700;font-size:15px;color:var(--ink-soft);background:none;border:0;border-radius:40px;cursor:pointer;}
.cf-go:focus-visible,.cf-no:focus-visible{outline:3px solid var(--teal);outline-offset:3px;}
@keyframes cfIn{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.cf-ov{animation:none}}`;
const GATE_HTML = `<div id="sbx-gate" class="sbx-gate"><div class="sbx-state"><div class="sbx-spin"></div>確認觀看權限中…</div><noscript><p class="sbx-state">請開啟瀏覽器的 JavaScript 才能看課。</p></noscript></div>`;

// 判斷方式同《腦力極限-初階課》教室（tools/integrate-brain-limit.mjs）：沒登入→login.html?next=；
// login 模式登入就直接打開（免費課不跳確認窗、不寫 lesson_confirms）；Vimeo 寫在 data-sbx-src，放行後才換成 src。
// paid 模式看 member_course_ids()，RPC 出錯才退回查自己的 enrollments。
// 確認窗「衝啊！繼續下一章！」：每章第一次打開按確定才顯示並寫 lesson_confirms（退費「上課未超過六分之一」靠這份紀錄算）。
const GATE_JS = `<script type="module">
const COURSE_ID=${JSON.stringify(CFG.courseId)},MODE=${JSON.stringify(GATE)},PAID_ALSO=${JSON.stringify(CFG.paidAlso)},HOME=${JSON.stringify(HOME)};
const gate=document.getElementById('sbx-gate'),lab=document.getElementById('sbx-lab');
const LOCAL=/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname);
// 本機測試開關（?mk_test=anon／nobuy／buy／off，記在 localStorage mk_lab_test）：hostname 不是 localhost／127.0.0.1 一律無效
let TEST=null;
if(LOCAL){try{const q=new URLSearchParams(location.search),v=q.get('mk_test');if(['anon','nobuy','buy'].includes(v))localStorage.setItem('mk_lab_test',v);if(v==='off')localStorage.removeItem('mk_lab_test');if(q.get('mk_reset')==='1')localStorage.removeItem('sb_cf:local-test:'+COURSE_ID);TEST=localStorage.getItem('mk_lab_test');}catch(e){}if(!['anon','nobuy','buy'].includes(TEST))TEST=null;}
if(TEST){const b=document.createElement('div');b.className='sbx-test';b.textContent='本機測試模式：'+TEST+'（門禁 '+MODE+'）';document.body.appendChild(b);}
let sb=null;
const toLogin=()=>location.replace('/login.html?next='+encodeURIComponent(location.href));
const open=()=>{gate.remove();lab.hidden=false;
  document.querySelectorAll('iframe[data-sbx-src]').forEach(f=>{f.src=f.getAttribute('data-sbx-src');f.removeAttribute('data-sbx-src');});
  if(location.hash){const t=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(t)t.scrollIntoView();}};
const UNIT=(()=>{const c=document.body.dataset.chapter||'';return /^ch\\d{2}$/.test(c)?c:'';})();
const UNIT_TITLE=document.title.split('｜')[0];
const leave=()=>{let same=false;try{same=!!document.referrer&&new URL(document.referrer).origin===location.origin;}catch(e){}
  if(same&&history.length>1)history.back();else location.href=HOME;};
const ask=()=>new Promise(res=>{
  const ov=document.createElement('div');ov.className='cf-ov';
  ov.innerHTML='<div class="cf-box" role="dialog" aria-modal="true" aria-labelledby="cfT" aria-describedby="cfN"><p class="cf-ch"></p><h2 class="cf-t" id="cfT">衝啊！繼續下一章！</h2><p class="cf-note" id="cfN">按確定就算上過這一章</p><div class="cf-btns"><button type="button" class="cf-go">確定</button><button type="button" class="cf-no">先不要</button></div></div>';
  ov.querySelector('.cf-ch').textContent=UNIT_TITLE;
  const done=(ok)=>{document.removeEventListener('keydown',key,true);ov.remove();res(ok);};
  const key=(e)=>{if(e.key==='Escape'){e.preventDefault();done(false);}else if(e.key==='Tab'){const b=[...ov.querySelectorAll('button')],i=b.indexOf(document.activeElement);e.preventDefault();b[(i+(e.shiftKey?b.length-1:1))%b.length].focus();}};
  ov.querySelector('.cf-go').onclick=()=>done(true);
  ov.querySelector('.cf-no').onclick=()=>done(false);
  document.addEventListener('keydown',key,true);
  document.body.appendChild(ov);
  ov.querySelector('.cf-go').focus({preventScroll:true});
});
// 寫入失敗也照樣讓學員看課，只在主控台留錯誤；本機記一份，同一台瀏覽器不會一直被問。本機測試模式只記在瀏覽器、不寫資料庫。
const unitGate=async(uid)=>{
  if(!UNIT)return open();
  const store='sb_cf:'+uid+':'+COURSE_ID;let keys=[];
  try{keys=JSON.parse(localStorage.getItem(store)||'[]');}catch(e){}
  if(!Array.isArray(keys))keys=[];
  if(keys.includes(UNIT))return open();
  if(!TEST){
    try{
      const {data,error}=await sb.from('lesson_confirms').select('chapter_key').eq('course_id',COURSE_ID).eq('chapter_key',UNIT);
      if(error)throw error;
      if(data&&data.length)return open();
    }catch(e){console.error('[lesson_confirms] 讀取已確認章節失敗（不影響看課）',e);}
  }
  gate.innerHTML='';
  if(!(await ask()))return leave();
  keys.push(UNIT);try{localStorage.setItem(store,JSON.stringify(keys));}catch(e){}
  if(!TEST){
    sb.from('lesson_confirms').insert({course_id:COURSE_ID,chapter_key:UNIT,chapter_title:UNIT_TITLE.slice(0,200)})
      .then(({error})=>{if(error&&error.code!=='23505'&&!/duplicate|unique/i.test(error.message||''))console.error('[lesson_confirms] 寫入失敗（不影響看課）',error);})
      .catch(e=>console.error('[lesson_confirms] 寫入失敗（不影響看課）',e));
  }
  open();
};
const card=(ic,h,p,btns)=>{gate.innerHTML='<div class="sbx-lock"><div class="ic">'+ic+'</div><h2>'+h+'</h2><p>'+p+'</p><div class="sbx-btns">'+btns+'</div></div>';};
const deny=()=>card('🔒','這是${BOOK}學員內容','開通${BOOK}就能看。',
  '${CFG.intro ? `<a class="sbx-btn main" href="/${CFG.intro}">看${BOOK}介紹 →</a>` : ''}<a class="sbx-btn ghost" href="/member.html">回我的課程</a>');
const oops=()=>card('⚠️','暫時無法確認觀看權限','網路可能不穩，請重新整理再試一次。','<a class="sbx-btn ghost" href="/member.html">回我的課程</a>');
document.querySelectorAll('[data-sbx-logout]').forEach(a=>a.addEventListener('click',async e=>{
  e.preventDefault();
  if(TEST){try{localStorage.removeItem('mk_lab_test');}catch(x){}}
  else if(sb){try{await sb.auth.signOut();}catch(x){}}
  location.href='/login.html';
}));
setTimeout(()=>{if(lab.hidden&&gate.isConnected&&!gate.querySelector('.sbx-lock')&&!document.querySelector('.cf-ov'))oops();},20000);
(async()=>{
  if(TEST){if(TEST==='anon')return toLogin();if(MODE==='login')return open();return TEST==='buy'?unitGate('local-test'):deny();}
  try{
    const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb=createClient('https://gfuqizxzihgydzyqywun.supabase.co','sb_publishable_4OkL-CDoS542x8odCTWbtQ_DzKR7dMv');
    const {data:{session}}=await sb.auth.getSession();
    if(!session)return toLogin();
    if(MODE==='login')return open();
    let ids=null;
    const {data:rpcIds,error:rpcErr}=await sb.rpc('member_course_ids');
    if(!rpcErr&&Array.isArray(rpcIds)){ids=rpcIds.map(x=>(x&&typeof x==='object')?x.member_course_ids:x);}
    else{
      const {data:enroll,error:eErr}=await sb.from('enrollments').select('course_id').eq('user_id',session.user.id);
      if(eErr)throw eErr;
      ids=(enroll||[]).map(e=>e.course_id);
    }
    const hit=(id)=>id===COURSE_ID||PAID_ALSO.some(g=>g.endsWith('*')?String(id).startsWith(g.slice(0,-1)):g===id);
    ids.some(hit)?unitGate(session.user.id):deny();
  }catch(e){oops();}
})();
</script>`;

const ANS_JS = (ch) => `<script>
(function(){
  var K='mk_ans:${CFG.courseId}:${ch.key}',d={},tm=null;
  try{d=JSON.parse(localStorage.getItem(K)||'{}')||{};}catch(e){d={};}
  var st=document.querySelectorAll('.ans-status');
  function say(t){for(var i=0;i<st.length;i++)st[i].textContent=t;}
  function save(){clearTimeout(tm);tm=null;try{localStorage.setItem(K,JSON.stringify(d));var n=new Date();say('已自動存在這台裝置的瀏覽器（'+('0'+n.getHours()).slice(-2)+':'+('0'+n.getMinutes()).slice(-2)+'）');}catch(e){say('這台瀏覽器沒辦法儲存，重要的答案請另外抄下來');}}
  var fs=document.querySelectorAll('textarea[data-ans]');
  for(var i=0;i<fs.length;i++)(function(t){
    if(typeof d[t.id]==='string')t.value=d[t.id];
    t.addEventListener('input',function(){d[t.id]=t.value;clearTimeout(tm);tm=setTimeout(save,400);});
  })(fs[i]);
  window.addEventListener('pagehide',function(){if(tm)save();});
})();
</script>`;

const LAB_CSS = `:root{--indigo:#151731;--indigo-2:#22264f;--paper:#FAF9F5;--paper-2:#F2F0E8;--ink:#1B1D33;--ink-soft:#4f5370;--amber:#FFB020;--orange:#FF8A3D;--teal:#16B0A8;--teal-deep:#0b7d77;--hair:rgba(21,23,49,.12);--sans:"Noto Sans TC",sans-serif;--round:"Baloo 2","Noto Sans TC",sans-serif;--sh-sm:0 6px 20px rgba(21,23,49,.06);--sh-md:0 18px 44px rgba(21,23,49,.12);--grad:linear-gradient(135deg,#FFB020,#FF8A3D);--gold:#E7B85A;--gold-2:#F5D27A;--black:#0b0a08;--gold-grad:linear-gradient(120deg,#FFF1C2 0%,#F5D27A 35%,#D9A441 70%,#B8862B 100%);}
*{margin:0;padding:0;box-sizing:border-box;}
[hidden]{display:none !important;}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;}
body{background:var(--paper);color:var(--ink);font-family:var(--sans);font-size:17px;line-height:1.85;-webkit-font-smoothing:antialiased;}
@media(min-width:760px){body{font-size:17.5px;}}
a{color:var(--teal-deep);text-underline-offset:3px;}
h1,h2,h3,.round{font-family:var(--round);color:var(--indigo);line-height:1.35;}
img{max-width:100%;height:auto;display:block;}
:focus-visible{outline:3px solid var(--orange);outline-offset:3px;border-radius:6px;}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}
.wrap{max-width:860px;margin:0 auto;padding:0 clamp(16px,4vw,32px);}
.wrap.wide{max-width:1120px;}
.nav{background:rgba(250,249,245,.94);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--hair);position:sticky;top:0;z-index:30;}
.nav-in{display:flex;align-items:center;gap:14px;min-height:58px;max-width:1160px;margin:0 auto;padding:6px clamp(16px,4vw,40px);}
.brand{font-family:var(--round);font-weight:800;font-size:26px;letter-spacing:1px;color:var(--indigo);text-decoration:none;flex:none;line-height:1;}
.brand .acc{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;}
.crumb{font-size:14.5px;color:var(--ink-soft);display:flex;flex-wrap:wrap;gap:2px 8px;min-width:0;line-height:1.5;}
.crumb a{color:var(--ink-soft);text-decoration:none;}
.crumb a:hover{color:var(--indigo);text-decoration:underline;}
.crumb .sep{opacity:.5;}
/* 章首 */
.ch-hero{background:radial-gradient(120% 120% at 15% 0%,#241d10,var(--black) 70%);color:#F3ECDD;padding:clamp(28px,5vw,52px) 0 clamp(24px,4vw,40px);}
.ch-no{display:inline-block;font-family:var(--round);font-weight:800;font-size:14px;letter-spacing:.16em;color:var(--gold-2);border:1px solid rgba(245,210,122,.45);border-radius:30px;padding:2px 14px;}
.ch-hero h1{font-size:clamp(28px,5vw,44px);font-weight:800;margin:12px 0 4px;background:var(--gold-grad);-webkit-background-clip:text;background-clip:text;color:transparent;}
.ch-sub{font-size:clamp(18px,2.4vw,21px);font-weight:700;color:#fff;}
.ch-goal{margin-top:14px;font-size:16px;color:rgba(243,236,221,.9);border-left:3px solid var(--gold);padding-left:12px;}
.ch-goal strong{color:var(--gold-2);}
.ch-tracks{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;}
.tk{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:700;color:#1a1206;background:var(--gold-grad);border-radius:30px;padding:2px 12px;}
.tk.b{background:linear-gradient(135deg,#7fe0d9,#16B0A8);color:#06231f;}
.toc{position:sticky;top:58px;z-index:20;background:rgba(250,249,245,.96);border-bottom:1px solid var(--hair);}
.toc .wrap{display:flex;gap:6px;overflow-x:auto;padding-top:8px;padding-bottom:8px;scrollbar-width:none;}
.toc a{flex:none;font-size:15px;font-weight:700;color:var(--indigo);text-decoration:none;border:1px solid var(--hair);background:#fff;border-radius:30px;padding:0 14px;min-height:40px;display:inline-flex;align-items:center;}
.toc a:hover{border-color:var(--indigo);}
/* 五段 */
.sec{background:#fff;border:1px solid var(--hair);border-radius:22px;box-shadow:var(--sh-sm);padding:clamp(20px,4vw,36px);margin:22px 0;scroll-margin-top:120px;border-top:6px solid var(--indigo);}
.s-case{border-top-color:var(--teal);}.s-review{border-top-color:var(--amber);}.s-reflect{border-top-color:var(--orange);}.s-example{border-top-color:#B8862B;}.s-src{border-top-color:#c9c6bb;background:var(--paper-2);}
.sec h2{font-size:clamp(24px,3.6vw,30px);font-weight:800;margin-bottom:12px;display:flex;align-items:center;gap:10px;}
.sno{display:inline-grid;place-items:center;flex:none;width:40px;height:40px;border-radius:12px;background:var(--indigo);color:var(--gold-2);font-size:20px;}
.s-case .sno{background:var(--teal);color:#fff;}.s-review .sno{background:var(--amber);color:#1a1206;}.s-reflect .sno{background:var(--orange);color:#fff;}.s-example .sno{background:#B8862B;color:#fff;}
.sec h3{font-size:clamp(19px,2.6vw,22px);font-weight:800;margin:26px 0 8px;padding-left:12px;border-left:4px solid var(--amber);}
.sec h2+h3,.sec h2+figure+h3{margin-top:14px;}
.sec p{margin:8px 0;}
.sec ul,.sec ol{margin:8px 0 8px 1.4em;}
.sec li{margin:5px 0;padding-left:2px;}
.sec li::marker{color:#B8862B;font-weight:800;}
.sec li>ul,.sec li>ol{margin-top:4px;margin-bottom:4px;}
.sec strong{color:var(--indigo);background:linear-gradient(transparent 62%,rgba(255,176,32,.32) 62%);}
.sec blockquote{margin:12px 0;padding:12px 16px;background:var(--paper-2);border-radius:12px;border-left:4px solid var(--gold);color:var(--ink);font-size:.96em;}
.s-src li{font-size:15.5px;overflow-wrap:anywhere;}
.s-src a{word-break:break-all;}
.fig{margin:16px 0;}
.fig img{width:100%;border-radius:16px;box-shadow:var(--sh-md);background:#141236;}
.fig figcaption{font-size:14px;color:var(--ink-soft);text-align:center;margin-top:6px;}
.tbl{overflow-x:auto;margin:12px 0;}
.tbl table{border-collapse:collapse;width:100%;font-size:15.5px;background:#fff;}
.tbl th{background:var(--indigo);color:var(--gold-2);text-align:left;padding:10px 12px;font-weight:700;}
.tbl td{border-top:1px solid var(--hair);padding:10px 12px;vertical-align:top;}
.tbl tr:nth-child(even) td{background:#fbfaf6;}
@media(max-width:640px){.tbl thead{display:none;}.tbl table,.tbl tbody,.tbl tr,.tbl td{display:block;width:100%;}.tbl tr{border:1px solid var(--hair);border-radius:12px;margin:0 0 10px;overflow:hidden;}.tbl td{border-top:0;padding:6px 12px;}.tbl td:first-child{background:var(--paper-2) !important;font-weight:700;}.tbl td[data-label]:not([data-label=""])::before{content:attr(data-label);display:block;font-size:12.5px;font-weight:700;color:#8a5a0f;}}
/* 作答 */
.form{display:grid;gap:14px;margin:12px 0;}
.fq,.frow{background:var(--paper);border:1px solid var(--hair);border-radius:16px;padding:14px 16px;}
.fq label{display:block;font-weight:700;color:var(--indigo);margin-bottom:6px;}
.fhint{font-size:14.5px;color:var(--ink-soft);margin:-2px 0 6px !important;}
.frow{min-width:0;}
.frow legend{font-weight:800;color:var(--indigo);padding:0 6px;margin-left:-6px;}
.fk{display:inline-block;font-size:12.5px;font-weight:700;color:#8a5a0f;background:rgba(255,176,32,.18);border-radius:8px;padding:0 8px;margin-right:8px;vertical-align:2px;}
.fcells{display:grid;gap:10px;margin-top:4px;}
@media(min-width:760px){.fcells{grid-template-columns:repeat(2,1fr);}}
.fc label{display:block;font-size:14.5px;font-weight:700;color:var(--ink-soft);margin-bottom:4px;}
textarea{width:100%;min-height:76px;font:inherit;font-size:16px;line-height:1.7;color:var(--ink);background:#fff;border:1.5px solid rgba(21,23,49,.18);border-radius:12px;padding:10px 12px;resize:vertical;field-sizing:content;}
textarea:focus{outline:none;border-color:var(--teal);box-shadow:0 0 0 3px rgba(22,176,168,.18);}
textarea::placeholder{color:#9a9db0;}
li>textarea{margin-top:6px;}
.ans-status{font-size:14px;color:var(--teal-deep);margin-top:4px !important;}
.ans{margin:16px 0;border:2px dashed rgba(184,134,43,.55);border-radius:16px;background:#fffaf0;}
.ans summary{cursor:pointer;list-style:none;padding:14px 18px;min-height:52px;display:flex;align-items:center;gap:10px;font-family:var(--round);font-weight:800;font-size:18px;color:#8a5a0f;}
.ans summary::-webkit-details-marker{display:none;}
.ans summary::before{content:"＋";display:inline-grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;background:var(--gold-grad);color:#1a1206;font-size:16px;}
.ans[open] summary::before{content:"－";}
.ans-b{padding:0 18px 16px;}
/* 上下章 */
.pager{display:grid;gap:12px;margin:30px 0 10px;}
@media(min-width:700px){.pager{grid-template-columns:1fr 1fr;}}
.pg{display:block;background:#fff;border:1px solid var(--hair);border-radius:16px;padding:14px 18px;text-decoration:none;color:var(--indigo);box-shadow:var(--sh-sm);min-height:44px;}
.pg:hover{border-color:var(--indigo);}
.pg small{display:block;font-size:13px;font-weight:700;color:var(--ink-soft);}
.pg b{font-family:var(--round);font-size:18px;}
.pg.next{text-align:right;}
.route-next{display:flex;flex-wrap:wrap;gap:8px 18px;justify-content:center;font-size:15px;margin:8px 0 30px;}
.route-next a{font-weight:700;display:inline-flex;align-items:center;min-height:44px;}
/* 教室首頁 */
.lab-hero{background:radial-gradient(120% 120% at 15% 0%,#241d10,var(--black) 70%);color:#F3ECDD;padding:clamp(30px,5vw,56px) 0;}
.lab-hero h1{font-size:clamp(32px,5.6vw,52px);font-weight:800;background:var(--gold-grad);-webkit-background-clip:text;background-clip:text;color:transparent;margin:10px 0 6px;}
.lab-hero p{font-size:17px;max-width:40em;}
.lab-hero h1 .nw{display:inline-block;}
.lab-hero p+p{margin-top:10px;}
.sec-h{font-size:clamp(24px,3.4vw,30px);font-weight:800;margin:clamp(30px,5vw,50px) 0 16px;}
.routes{display:grid;gap:18px;}
@media(min-width:860px){.routes{grid-template-columns:1fr 1fr;}}
.route{background:#fff;border:1px solid var(--hair);border-radius:20px;box-shadow:var(--sh-sm);padding:20px 22px;}
.route h3{font-size:22px;font-weight:800;display:flex;align-items:center;gap:10px;}
.route p{font-size:15.5px;color:var(--ink-soft);margin:6px 0 10px;}
.route ol{list-style:none;counter-reset:r;display:grid;gap:4px;}
.route li{counter-increment:r;}
.route li a{display:flex;align-items:center;gap:10px;min-height:44px;text-decoration:none;color:var(--indigo);font-weight:700;border-radius:10px;padding:2px 6px;}
.route li a:hover{background:var(--paper-2);}
.route li a::before{content:counter(r);display:inline-grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;background:var(--indigo);color:var(--gold-2);font-family:var(--round);font-size:14px;}
.route li small{font-weight:500;color:var(--ink-soft);font-size:13.5px;}
.cards{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));margin-bottom:40px;}
.card{background:#fff;border:1px solid var(--hair);border-radius:18px;overflow:hidden;box-shadow:var(--sh-sm);text-decoration:none;color:var(--ink);display:flex;flex-direction:column;transition:transform .2s,box-shadow .2s;}
.card:hover{transform:translateY(-3px);box-shadow:var(--sh-md);}
.card img{width:100%;aspect-ratio:16/9;object-fit:cover;background:#141236;}
.card-b{padding:12px 16px 16px;}
.card-no{font-family:var(--round);font-weight:800;font-size:13px;letter-spacing:.1em;color:#8a5a0f;}
.card h3{font-size:19px;font-weight:800;margin:2px 0;}
.card p{font-size:14.5px;color:var(--ink-soft);line-height:1.65;}
.lab-hero p.lab-from{font-size:15.5px;margin-top:12px;color:rgba(243,236,221,.85);}
.lab-from a{color:var(--gold-2);font-weight:700;white-space:nowrap;display:inline-flex;align-items:center;min-height:44px;margin-left:.4em;}
/* 影片 */
.vid{position:relative;aspect-ratio:16/9;margin:22px 0 0;border-radius:18px;overflow:hidden;background:#141236;box-shadow:var(--sh-md);}
.vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0;}
.vid-soon{display:grid;place-items:center;text-align:center;padding:20px;background:radial-gradient(120% 120% at 15% 0%,#241d10,var(--black) 70%);color:#F3ECDD;}
.vid-soon .ic{font-size:clamp(30px,6vw,44px);line-height:1;margin-bottom:10px;}
.vid-soon b{display:block;font-family:var(--round);font-weight:800;font-size:clamp(18px,3vw,24px);color:var(--gold-2);}
${FREE ? '' : GATE_CSS}
${FOOT_CSS}`;

// 分享網址貼到 LINE／FB 要有預覽；頁面本身 noindex，不放 JSON-LD
function labHead(title, desc, url) {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
${GA_HEAD}
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="強腦力 SkyBraining">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${SITE}/${P}-og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="zh_TW">
<meta name="twitter:card" content="summary_large_image">
${ICONS}
${FONTS}
<style>
${LAB_CSS}
</style>
</head>`;
}
function labNav(crumbs) {
  const c = crumbs.map((x) => (x.href ? `<a href="${x.href}">${esc(x.t)}</a>` : `<span aria-current="page">${esc(x.t)}</span>`)).join('<span class="sep">›</span>');
  if (FREE) return `<header class="nav"><div class="nav-in"><a class="brand" href="/">強<span class="acc">腦</span>力</a><nav class="crumb" aria-label="你在這裡">${c}</nav></div></header>`;
  return `<header class="nav"><div class="nav-in"><a class="brand" href="/">強<span class="acc">腦</span>力</a><nav class="crumb" aria-label="你在這裡"><a href="/member.html">我的課程</a><span class="sep">›</span>${c}</nav><a class="sbx-out" href="/login.html" data-sbx-logout>登出</a></div></header>`;
}
const LAB_OPEN = FREE ? '<div id="sbx-lab">' : GATE_HTML + '\n<div id="sbx-lab" hidden>';
function labTail(extraJs = '') {
  return `${FOOT_HTML}
${FOOT_JS}
${extraJs}${FREE ? '' : GATE_JS}
</body>
</html>
`;
}
const trackOf = (no) => TRACKS.filter((t) => t.chapters.includes(no)).map((t) => ({ t, pos: t.chapters.indexOf(no) + 1 }));

function chapterPage(ch) {
  const { goal, html } = chapterBody(ch);
  const tks = trackOf(ch.no).map(({ t, pos }) => `<span class="tk ${t.key}">${t.tag}・${esc(t.name)} 第 ${pos} 章</span>`).join('');
  const prev = ch.no > 1 ? byNo(ch.no - 1) : null, next = ch.no < 12 ? byNo(ch.no + 1) : null;
  const routeNext = trackOf(ch.no).map(({ t, pos }) => {
    const n = t.chapters[pos];
    return n ? `<a href="${byNo(n).page}">${t.tag}路線下一章：第 ${n} 章 ${esc(byNo(n).title)} →</a>` : `<a href="${HOME}">${t.tag}路線走完了，回課程首頁 →</a>`;
  }).join('');
  const src = vimeo((CFG.videos || {})[ch.nn]);
  const video = src
    ? `<div class="vid"><iframe ${FREE ? 'src' : 'data-sbx-src'}="${src}" title="第 ${ch.no} 章 ${esc(ch.title)}｜影片" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
    : `<div class="vid vid-soon" role="note"><div><div class="ic" aria-hidden="true">🎬</div><b>影片上傳中，稍後回來看</b></div></div>`;
  return `${labHead(`第 ${ch.no} 章　${ch.title}｜${SHORT}｜強腦力`, `${BOOK}第 ${ch.no} 章 ${ch.title}：${plain(ch.sub)}`, SITE + ch.page)}
<body data-chapter="${ch.key}">
${labNav([{ t: SHORT, href: HOME }, { t: `第 ${ch.no} 章` }])}
${LAB_OPEN}
<div class="ch-hero"><div class="wrap">
<span class="ch-no">第 ${ch.no} 章</span>
<h1>${esc(ch.title)}</h1>
<p class="ch-sub">${inline(ch.sub)}</p>
${goal ? `<p class="ch-goal">${inline(goal)}</p>` : ''}
<div class="ch-tracks">${tks}</div>
</div></div>
<nav class="toc" aria-label="這一章的段落"><div class="wrap"><a href="#theory">一 理論</a><a href="#case">二 案例</a><a href="#review">三 檢討</a><a href="#reflect">四 反思</a><a href="#example">五 舉例</a><a href="#sources">來源</a></div></nav>
<main class="wrap">
${video}
${html}
<div class="pager">${prev ? `<a class="pg" href="${prev.page}"><small>← 上一章</small><b>第 ${prev.no} 章 ${esc(prev.title)}</b></a>` : `<a class="pg" href="${HOME}"><small>←</small><b>回課程首頁</b></a>`}${next ? `<a class="pg next" href="${next.page}"><small>下一章 →</small><b>第 ${next.no} 章 ${esc(next.title)}</b></a>` : `<a class="pg next" href="${HOME}"><small>→</small><b>回課程首頁</b></a>`}</div>
<p class="route-next">${routeNext}</p>
</main>
</div>
${labTail(ANS_JS(ch) + '\n')}`;
}

function labIndex() {
  const routes = TRACKS.map((t) => `<div class="route"><h3><span class="tk ${t.key}">${t.tag}</span>${esc(t.name)}（${t.chapters.length} 章）</h3><p>${esc(t.who)}</p><ol>${t.chapters.map((n) => `<li><a href="${byNo(n).page}">第 ${n} 章 ${esc(byNo(n).title)}</a></li>`).join('')}</ol></div>`).join('');
  const cards = chapters.map((c) => `<a class="card" href="${c.page}"><img src="${IMGB}/640/${c.diaName}" width="640" height="360" alt="第 ${c.no} 章 ${esc(c.title)} 圖解" loading="lazy" decoding="async"><div class="card-b"><span class="card-no">第 ${c.no} 章</span><h3>${esc(c.title)}</h3><p>${esc(plain(c.sub))}</p></div></a>`).join('');
  // 「百億」那句與不合作句照法遵 T1423 必改 1、必改 3 通過的字，不改寫
  const from = CFG.from ? `\n<p class="lab-from">${esc(CFG.from.text)}${CFG.from.link ? `<a href="${esc(CFG.from.link)}">${esc(CFG.from.linkText)}</a>` : ''}</p>` : '';
  return `${labHead(`${NAME}｜強腦力`, `${BOOK}12 章：${chapters.map((c) => c.title).join('、')}。每章五段：理論、案例、檢討、反思、舉例。`, `${SITE}/${CFG.out}`)}
<body>
${labNav([{ t: SHORT }])}
${LAB_OPEN}
<div class="lab-hero"><div class="wrap wide">
<span class="ch-no">線上課教室</span>
<h1>${NAME.includes('：') ? `<span class="nw">《${esc(NAME.split('：')[0])}：</span><span class="nw">${esc(NAME.split('：').slice(1).join('：'))}》</span>` : esc(BOOK)}</h1>
<p>12 章，每章五段：理論、案例、檢討、反思、舉例。挑一條路線照順序走，也可以直接點你最想學的那一章。作答表寫的答案，會自動存在這台裝置的瀏覽器。</p>${NAME.includes('百億') ? '\n<p>課名的「百億」，說的是課裡拆給你看的 Apple、Costco、Amazon 這些品牌；你學的是它們用過、小店也搬得動的方法。這些品牌跟強腦力沒有合作關係，是拿來當教材拆給你看的。</p>' : ''}${from}
</div></div>
<main class="wrap wide">
<h2 class="sec-h">選一條路線</h2>
<div class="routes">${routes}</div>
<h2 class="sec-h">全部 12 章</h2>
<div class="cards">${cards}</div>
</main>
</div>
${labTail()}`;
}

/* ---------- 介紹頁 ---------- */
function introPage() {
  const page = CFG.intro;
  const url = `${SITE}/${page}`;
  const cta = GATE === 'login' ? { t: '登入就能上課 →', href: LOGIN_NEXT }
    : PRICE ? { t: `立即開通 ${PRICE}`, href: `checkout.html?course=${CFG.courseId}` } : { t: '即將開放', href: null };
  const btn = (cls, extra) => cta.href ? `<a class="${cls}" href="${esc(cta.href)}" data-mk-cta ${extra}>${esc(cta.t)}</a>` : `<a class="${cls} is-soon" aria-disabled="true" data-mk-cta ${extra}>${esc(cta.t)}</a>`;
  const priceNote = GATE === 'login' ? (PRICE ? '現在登入就能先上。' : '價格即將公布，現在登入就能先上。') : PRICE ? '買斷，永久觀看。' : '價格即將公布。';
  const titleTag = `行銷課程${BOOK}12 章線上課：定位到漏斗一次學｜強腦力`;
  const desc = `行銷課程${BOOK}：12 章帶你學定位、痛點行銷、FAB、說服六原則、定價、銷售流程、異議處理、網路行銷、內容、短影音、名單與行銷漏斗。每章用真實案例拆解，再用台灣小生意的情境讓你在網頁上直接作答。`;
  const ogT = `${BOOK}行銷線上課｜12 章從定位到漏斗`;
  const ogD = '每章五段：理論、案例、檢討、反思、舉例。真實案例附來源，作答表在網頁上直接寫。';
  const chCards = chapters.map((c) => {
    const badges = trackOf(c.no).map(({ t, pos }) => `<span class="mk-tk ${t.key}">${t.tag} ${pos}</span>`).join('');
    return `<article class="mk-ch reveal" id="ch${c.nn}"><img src="${CFG.out}/images/640/${c.diaName}" width="640" height="360" alt="行銷課程第 ${c.no} 章 ${esc(c.title)} 圖解" loading="lazy" decoding="async"><div class="mk-ch-b"><p class="mk-ch-no">第 ${c.no} 章 ${badges}</p><h3>${esc(c.title)}</h3><p>${esc(plain(c.sub))}</p></div></article>`;
  }).join('\n');
  const routes = TRACKS.map((t) => `<div class="mk-route reveal"><h3><span class="mk-tk ${t.key}">${t.tag}</span>${esc(t.name)}<small>${t.chapters.length} 章</small></h3><p class="mk-who">${esc(t.who)}</p><ol>${t.chapters.map((n) => `<li><a href="#ch${byNo(n).nn}">第 ${n} 章 ${esc(byNo(n).title)}</a><span>${esc(plain(byNo(n).sub))}</span></li>`).join('')}</ol><p class="mk-flow">${esc(t.flow)}</p></div>`).join('\n');
  const shared = TRACKS[0].chapters.filter((n) => TRACKS[1].chapters.includes(n));
  const faq = [
    [`${BOOK}要多少錢？`, PRICE ? [`${PRICE}，買斷，永久觀看。`] : GATE === 'login' ? ['價格即將公布。現在登入就能先上，想第一個知道價格，加 LINE 官方帳號問我們。'] : ['價格即將公布。想第一個知道，加 LINE 官方帳號問我們。']],
    ['我該走哪一條路線？', TRACKS.map((t) => `${t.tag}路線「${t.name}」：${t.who}`)],
    ['這門行銷課適合誰？', ['自己開店、接案、當業務，或是想把產品、服務、課程賣出去的你。', '每章的舉例都是台灣小生意的情境，例如巷口早餐店、手作甜點、健身教練、民宿。']],
    ['案例是真的嗎？', ['沒標「舉例」的案例，都是公開、查得到的真實品牌故事或研究，每章最後列出來源，你可以自己點開看。', '這些品牌跟強腦力沒有合作關係，是拿來當教材拆給你看的。', '「舉例」裡的店名、人物、數字，是為了讓你練習設計的情境。']],
    ['作答表寫的答案會不見嗎？', ['答案會自動存在你這台裝置的瀏覽器，重新整理、明天再回來都還在。', '換一台手機、或清除瀏覽資料就看不到，重要的答案記得另外抄下來。']],
    ['要準備什麼？手機可以上嗎？', ['手機、平板、電腦都能上，作答表直接在畫面上寫。登入就能開始。']],
  ];
  const ld = {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'Course', '@id': url + '#course', name: NAME, description: `${BOOK}是強腦力 SkyBraining 的線上行銷課程：12 章，每章五段（理論、案例、檢討、反思、舉例），從定位、痛點行銷、FAB、說服六原則、定價與報價、銷售流程、異議處理，到網路行銷、內容行銷、短影音、Email／LINE 名單與行銷漏斗。`,
        url, inLanguage: 'zh-TW', image: `${SITE}/${P}-og.jpg`, educationalLevel: '初階',
        teaches: chapters.map((c) => c.title),
        provider: { '@type': 'EducationalOrganization', '@id': `${SITE}/#org`, name: '強腦力 SkyBraining', url: SITE + '/' },
        instructor: { '@type': 'Person', '@id': `${SITE}/#sky`, name: 'Sky 老師' },
        hasPart: chapters.map((c) => ({ '@type': 'Course', name: c.title, description: plain(c.sub), provider: { '@id': `${SITE}/#org` } })),
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online', instructor: { '@id': `${SITE}/#sky` } },
        ...(PRICE ? { offers: { '@type': 'Offer', price: String(CFG.price), priceCurrency: 'TWD', category: 'Paid', url: `${SITE}/checkout.html?course=${CFG.courseId}` } } : {}) },
      { '@type': 'FAQPage', '@id': url + '#faq', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.join('\n') } })) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首頁', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: '精品課程', item: `${SITE}/courses.html` },
        { '@type': 'ListItem', position: 3, name: NAME, item: url }] },
    ],
  };
  const nav = I_NAV.replace(/<a class="nav-cta"[^>]*>[^<]*<\/a>/, () => cta.href ? `<a class="nav-cta" href="${esc(cta.href)}" data-mk-cta>${GATE === 'login' ? '登入上課' : '立即報名'}</a>` : `<a class="nav-cta is-soon" aria-disabled="true" data-mk-cta>即將開放</a>`);
  if (nav === I_NAV) fail('介紹頁導覽找不到 nav-cta');
  const css = I_CSS.replace(/<\/style>$/, `  /* ── 行銷課 ── */
  .mk-hl{list-style:none;display:grid;gap:12px;grid-template-columns:repeat(2,1fr);}
  .mk-hl li{position:relative;padding:16px 18px 16px 52px;background:#fff;border:1px solid var(--hair);border-radius:16px;box-shadow:var(--sh-sm);}
  .mk-hl li::before{content:"✓";position:absolute;left:18px;top:17px;width:22px;height:22px;border-radius:50%;background:var(--gold-grad);color:#1a1206;font-size:12px;font-weight:900;display:grid;place-items:center;line-height:1;margin-top:2px;}
  .mk-hl b{display:block;font-family:var(--round);font-size:18px;color:var(--indigo);}
  .mk-hl span{font-size:15.5px;color:var(--ink-soft);}
  .mk-routes-sec{background:var(--paper-2);padding:clamp(56px,8vw,92px) 0;}
  .mk-routes-sec h2,.mk-routes-sec .lead2{text-align:center;}
  .lead2{color:var(--ink-soft);margin:-10px auto 28px;max-width:40em;}
  .mk-routes{display:grid;grid-template-columns:1fr 1fr;gap:22px;}
  .mk-route{background:#fff;border:1px solid var(--hair);border-radius:22px;box-shadow:var(--sh-sm);padding:24px 24px 20px;}
  .mk-route h3{display:flex;align-items:center;gap:10px;font-size:24px;}
  .mk-route h3 small{margin-left:auto;font-family:var(--sans);font-size:14px;font-weight:700;color:var(--ink-soft);}
  .mk-who{font-size:15.5px;color:var(--ink-soft);margin:6px 0 12px;}
  .mk-route ol{list-style:none;counter-reset:r;display:grid;gap:8px;}
  .mk-route li{counter-increment:r;position:relative;padding-left:40px;}
  .mk-route li::before{content:counter(r);position:absolute;left:0;top:2px;width:28px;height:28px;border-radius:50%;background:var(--indigo);color:var(--gold-2);font-family:var(--round);font-weight:800;font-size:14px;display:grid;place-items:center;}
  .mk-route li a{font-weight:700;color:var(--indigo);display:block;}
  .mk-route li a:hover{text-decoration:underline;}
  .mk-route li span{display:block;font-size:14.5px;color:var(--ink-soft);line-height:1.6;}
  .mk-flow{margin-top:14px;font-size:14.5px;color:#8a5a0f;background:rgba(255,176,32,.12);border-radius:10px;padding:8px 12px;}
  .mk-tk{display:inline-grid;place-items:center;min-width:28px;height:26px;padding:0 8px;border-radius:14px;font-family:var(--sans);font-size:13px;font-weight:800;color:#1a1206;background:var(--gold-grad);vertical-align:1px;}
  .mk-tk.b{background:linear-gradient(135deg,#7fe0d9,#16B0A8);color:#06231f;}
  .mk-ch-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;}
  .mk-ch{background:linear-gradient(180deg,#1c1812,#120f0b);border:1px solid rgba(245,210,122,.35);border-radius:20px;overflow:hidden;box-shadow:0 18px 44px rgba(0,0,0,.4);}
  .mk-ch img{width:100%;aspect-ratio:16/9;object-fit:cover;background:#141236;}
  .mk-ch-b{padding:14px 18px 18px;}
  .mk-ch-no{font-size:14px;font-weight:800;color:var(--gold);display:flex;gap:6px;align-items:center;flex-wrap:wrap;}
  .mk-ch h3{color:var(--gold-2);font-size:21px;margin:4px 0;}
  .mk-ch p{font-size:15.5px;color:rgba(243,236,221,.86);line-height:1.65;}
  .mk-steps{list-style:none;counter-reset:st;display:grid;grid-template-columns:repeat(3,1fr);gap:20px;}
  .mk-steps li{counter-increment:st;position:relative;background:#fff;border:1px solid var(--hair);border-radius:20px;box-shadow:var(--sh-sm);padding:20px 20px 20px 66px;}
  .mk-steps li::before{content:counter(st);position:absolute;left:20px;top:20px;width:32px;height:32px;border-radius:50%;background:var(--indigo);color:var(--gold-2);font-family:var(--round);font-weight:800;display:grid;place-items:center;}
  .mk-steps b{display:block;font-family:var(--round);font-size:18px;color:var(--indigo);}
  .mk-steps span{font-size:15.5px;color:var(--ink-soft);}
  @media(max-width:900px){.mk-routes,.mk-steps{grid-template-columns:1fr;}.mk-ch-grid{grid-template-columns:repeat(2,1fr);}}
  @media(max-width:759px){.mk-hl{grid-template-columns:1fr;}.mk-ch-grid{grid-template-columns:1fr;}.mk-route{padding:20px 18px;}.mk-route h3{font-size:21px;}}
</style>`);
  const faqHtml = faq.map(([q, a]) => `  <div class="qa reveal"><h3>${esc(q)}</h3><div class="qa-a">${a.map((x) => `<p>${esc(x)}</p>`).join('')}</div></div>`).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
${LINE_INAPP}
${GA_HEAD}
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(titleTag)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="強腦力 SkyBraining">
<meta property="og:title" content="${esc(ogT)}">
<meta property="og:description" content="${esc(ogD)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/${P}-og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(ogT)}">
<meta property="og:locale" content="zh_TW">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogT)}">
<meta name="twitter:description" content="${esc(ogD)}">
<meta name="twitter:image" content="${SITE}/${P}-og.jpg">
${ICONS}
<link rel="preload" as="image" href="${P}-hero.webp" imagesrcset="${P}-hero-960.webp 960w, ${P}-hero.webp 1600w" imagesizes="(max-width:1200px) 70vw, 900px" media="(min-width:760px)" fetchpriority="high">
<link rel="preload" as="image" href="${P}-hero-m.webp" media="(max-width:759px)" fetchpriority="high">
${FONTS}
${css}
<script type="application/ld+json">
${JSON.stringify(ld)}
</script>
</head>
<body>
${nav}

<header class="hero">
  <picture class="hero-bg" aria-hidden="true"><source media="(max-width:759px)" srcset="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="><source media="(min-width:760px)" srcset="${P}-hero-960.webp 960w, ${P}-hero.webp 1600w" sizes="(max-width:1200px) 70vw, 900px"><img src="${P}-hero.webp" width="1600" height="900" alt="" fetchpriority="high" decoding="async"></picture>
  <div class="wrap hero-in">
    <p class="kicker">小生意行銷實戰</p>
    <h1>${esc(BOOK)}<span class="h1-2">行銷線上課</span></h1>
    <figure class="hero-m"><picture><source media="(min-width:760px)" srcset="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="><img src="${P}-hero-m.webp" width="800" height="400" alt="${esc(NAME)} 行銷課程：在家拍片賣線上烘焙課的小店老闆" fetchpriority="high" decoding="async"></picture></figure>
    <p class="spec">12 章｜每章五段：理論、案例、檢討、反思、舉例｜網頁上直接作答</p>
    <p class="one">每章先用真實案例拆給你看，再丟一個台灣小生意的情境讓你動手寫，<strong>寫完就是你自己的行銷草稿。</strong></p>
    <p class="price-line"><span class="price-num">${esc(PRICE || (GATE === 'login' ? '搶先開放' : '即將開放'))}</span>　${esc(priceNote)}</p>
    <div class="cta-row">
      ${btn('btn-main', 'data-cta="hero"')}
      <a class="btn-ghost" href="#content">看 12 章內容 ↓</a>
    </div>
    <p class="trust">線上全台都能上｜手機、電腦都能作答｜真實案例附來源</p>
    <div class="chips" role="navigation" aria-label="這一頁的段落"><a href="#highlights">課程亮點</a><a href="#routes">學習路線</a><a href="#content">12 章內容</a><a href="#faq">常見問題</a></div>
  </div>
</header>

<section class="def">
  <div class="wrap">
    <p>${esc(BOOK)}是強腦力 SkyBraining 的線上行銷課程：12 章，從定位、痛點行銷、FAB、說服六原則、定價與報價、銷售流程、異議處理，一路到網路行銷、內容行銷、短影音、Email／LINE 名單與行銷漏斗。</p>
    ${NAME.includes('百億') ? '<p>課名的「百億」，說的是課裡拆給你看的 Apple、Costco、Amazon 這些品牌；你學的是它們用過、小店也搬得動的方法。' : '<p>'}你可以選「從零到成交」或「網路行銷為主」其中一條路線照順序學，兩條各 8 章，合起來是完整 12 章。</p>
  </div>
</section>

<section class="who" id="highlights">
  <div class="wrap">
    <h2 class="reveal">一、行銷課程亮點：每一章都有這六樣</h2>
    <ul class="mk-hl reveal">
      <li><b>一張理論圖解</b><span>每個方法畫成一張圖，再拆成 3～5 個照著做的步驟，看一眼就記得住。</span></li>
      <li><b>真實案例</b><span>當時遇到什麼問題、做了什麼、發生了什麼，章末列出來源。</span></li>
      <li><b>案例檢討</b><span>哪裡做對、哪裡是運氣，換到台灣小生意還能不能用。</span></li>
      <li><b>反思題</b><span>每題都問你自己的生意，答案直接寫在頁面上。</span></li>
      <li><b>舉例情境＋作答表</b><span>一個台灣小生意的情境讓你動手寫，<strong>寫完再點開參考答案對照。</strong></span></li>
      <li><b>答案自動保存</b><span>寫到一半關掉也沒關係，回來接著寫。</span></li>
    </ul>
  </div>
</section>

<section class="mk-routes-sec" id="routes">
  <div class="wrap">
    <h2 class="reveal">二、行銷學習路線：從零到成交、網路行銷兩條路</h2>
    <p class="lead2 reveal">兩條各 8 章，第 ${shared.join('、')} 章兩條都有，合起來剛好是完整 12 章。</p>
    <div class="mk-routes">
${routes}
    </div>
  </div>
</section>

<section class="lessons" id="content">
  <div class="wrap">
    <h2 class="reveal">三、行銷課程 12 章內容：一章學會一個方法</h2>
    <p class="lead reveal">每章約 70 分鐘，理論、案例、檢討、反思、舉例五段一次走完。</p>
    <div class="mk-ch-grid">
${chCards}
    </div>
  </div>
</section>

<section class="how" id="how">
  <div class="wrap">
    <h2 class="reveal">四、線上行銷課怎麼上：看、寫、對答案</h2>
    <ol class="mk-steps reveal">
      <li><b>看圖解和案例</b><span>先看懂方法，再看真實品牌怎麼用。</span></li>
      <li><b>寫你的答案</b><span>反思題和作答表直接在頁面上寫，自動保存。</span></li>
      <li><b>點開參考答案</b><span>寫完再看，對照你漏了哪一步。</span></li>
    </ol>
  </div>
</section>

<section class="faq-sec" id="faq">
  <div class="wrap">
    <h2 class="reveal">五、行銷課程常見問題</h2>
${faqHtml}
  </div>
</section>

<section class="end">
  <div class="wrap">
    <p class="big reveal">先講清楚你是誰、客人痛什麼，生意才有人找上門。</p>
    <div class="cta-row reveal">${btn('btn-main', 'data-cta="end"')}</div>
    <p class="next reveal"><span>想先練腦力：<a href="course-brain-training-basic.html">《腦力極限-初階課》→</a></span><span>看全部課程：<a href="courses.html">精品課程 →</a></span></p>
  </div>
</section>

${I_FOOT}

${I_FAB}

${I_REVEAL}
<script>
/* 已登入（瀏覽器有登入紀錄）就把按鈕換成進教室；門禁模式與價格由 tools/integrate-marketing.mjs 的 CFG 決定 */
(function(){
  var MODE=${JSON.stringify(GATE)},HOME=${JSON.stringify(HOME)};
  if(MODE!=='login')return;
  var has=false;
  try{for(var i=0;i<localStorage.length;i++){if(/^sb-.+-auth-token$/.test(localStorage.key(i))){has=true;break;}}}catch(e){}
  if(!has)return;
  document.querySelectorAll('[data-mk-cta]').forEach(function(a){a.setAttribute('href',HOME);a.textContent=a.classList.contains('nav-cta')?'進教室':'進教室上課 →';});
})();
</script>
${I_SOCIAL}
${I_MENU}
${I_ANN}
<script>
(function(){
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest?e.target.closest('a.btn-main,a[data-cta]'):null;
    if(!a||typeof window.gtag!=='function')return;
    try{gtag("event","cta_click",{page:"${page}",cta:(a.textContent||'').replace(/\\s+/g,' ').replace(/\\s*→$/,'').trim()});}catch(err){}
  });
})();
</script>
</body>
</html>
`;
}

/* ---------- 產生 ---------- */
const made = [];
if (fs.existsSync(OUT)) for (const f of fs.readdirSync(OUT)) if (f.endsWith('.html')) fs.rmSync(path.join(OUT, f));
fs.mkdirSync(OUT, { recursive: true });
const imgs = NO_IMAGES ? [] : await images();
for (const ch of chapters) { fs.writeFileSync(path.join(OUT, ch.fileName), chapterPage(ch)); made.push(`${CFG.out}/${ch.fileName}`); }
fs.writeFileSync(path.join(OUT, 'index.html'), labIndex()); made.push(`${CFG.out}/index.html`);
if (CFG.intro) { fs.writeFileSync(path.join(ROOT, CFG.intro), introPage()); made.push(CFG.intro); }

// 檢查：頁面裡站內的圖與連結都要存在
const missing = new Set();
for (const rel of made) {
  const s = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of s.matchAll(/(?:src|href)="([^"#?:]+\.(?:html|webp|jpg))"/g)) {
    const p = m[1].startsWith('/') ? path.join(ROOT, m[1]) : path.join(ROOT, path.dirname(rel), m[1]);
    if (!fs.existsSync(p)) missing.add(`${rel} → ${m[1]}`);
  }
  for (const m of s.matchAll(/srcset="([^"]+)"/g)) for (const part of (m[1].startsWith('data:') ? [] : m[1].split(','))) {
    const u = part.trim().split(/\s+/)[0];
    if (!fs.existsSync(u.startsWith('/') ? path.join(ROOT, u) : path.join(ROOT, path.dirname(rel), u))) missing.add(`${rel} → ${u}`);
  }
}
if (missing.size) fail('連到不存在的檔：\n' + [...missing].join('\n'));
console.log(`完成：${made.length} 頁（${CFG.intro ? `介紹頁 /${CFG.intro}、` : ''}教室 /${CFG.out}/ 首頁＋12 章）；圖 ${NO_IMAGES ? '沿用（--no-images）' : imgs.length + ' 張'}`);
console.log(`課名 ${BOOK}｜價格 ${PRICE || '即將開放'}｜門禁 ${FREE ? '免登入' : GATE === 'login' ? '登入就能看' : '買了才能看'}｜影片 ${Object.values(CFG.videos || {}).filter(Boolean).length}/12｜課程代號 ${CFG.courseId}｜講義 ${MD_DIR}`);
