// 《腦力極限-初階課》：把課程站的上線版輸出（site-release/）帶進官網 /<目的路徑>/，加官網頁首頁尾、noindex、學員門禁。
// 用法（在網站根目錄）：node tools/integrate-brain-limit.mjs [課程站輸出資料夾] [--no-videos] [--out=brain-limit] [--course=brain-limit-basic] [--intro=/course-brain-training-basic.html]
//   本機 mp4 的影片位一律寫成「影片製作中」佔位；只在 localhost 預覽、且 <目的路徑>/videos-local.json 說有帶影片時才換回 <video>。
//   --no-videos：不帶本機 mp4（本機預覽也顯示佔位）。兩種模式產出的頁面一字不差，都可以 commit。
//   Vimeo 影片（課程站 videos.json 有 ID 的）是 player.vimeo.com 內嵌，照原樣保留。
// 每次重跑會先清空目的資料夾再全部重產，不留舊檔。<目的路徑>/videos/ 與 videos-local.json 不進 git。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const opt = (k, d) => { const a = ARGS.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const NO_VIDEOS = ARGS.includes('--no-videos');
const SRC = ARGS.find((a) => !a.startsWith('--')) || process.env.COURSE6_SRC || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/專案/線上課_六主題/site-release';
if (!fs.existsSync(path.join(SRC, 'index.html'))) {
  console.error('用法：node tools/integrate-brain-limit.mjs [課程站輸出資料夾] [--no-videos] [--out=…] [--course=…] [--intro=…]（資料夾要有 index.html）');
  process.exit(1);
}
const OUT_NAME = opt('out', 'brain-limit');
if (!/^[a-z0-9-]+$/.test(OUT_NAME)) { console.error('--out 只能用小寫英文、數字、連字號'); process.exit(1); }
const OUT = path.join(ROOT, OUT_NAME);
const COURSE_ID = opt('course', 'brain-limit-basic');
// 介紹頁（T1282 第四輪做好）；要換網址用 --intro= 或改這裡
const INTRO_URL = opt('intro', '/course-brain-training-basic.html');
// 誰看得到：本人（會員編號底下）有這門課，或有下面「算數」的任何一門課。
// 老闆 12-10：「購買任何課程都連結一起開通」「實體班 開通 體驗場不行」。免費課、婦女再就業課程老闆沒提，維持不算。
// 納入清單＋排除清單（排除優先）；member.html 與 watch.html 有同一份結果清單（BL_GIFT），改這裡要一起改。
const GIFT_GROUPS = {
  online: ['super-memory', 'super-thinking', 'strong-thinking-basic'], // 付費線上課
  bundle: ['bundle-all'],                                               // 全套大補包
  onsite: ['onsite-basic', 'onsite-advanced'],                          // 高雄實體初階班、進階班
  free: ['free-warmup', 'mindmap-free'],                                // 免費課（只要登入就會有開通紀錄）
  live: ['live-*'],                                                     // 3 小時體驗場（廣告專用場次）
  career: ['pro-*'],                                                    // 就業力／婦女再就業課程
};
const GIFT_ON = { online: true, bundle: true, onsite: true, free: false, live: false, career: false };
const GIFT_EXCLUDE = ['live-*'];
const matchId = (id, pat) => (pat.endsWith('*') ? id.startsWith(pat.slice(0, -1)) : id === pat);
const GIFT = Object.keys(GIFT_GROUPS).filter((k) => GIFT_ON[k]).flatMap((k) => GIFT_GROUPS[k]).filter((id) => !GIFT_EXCLUDE.some((x) => matchId(id, x)));
const COURSE_NAME = opt('name', '腦力極限-初階課');
const SKIP_DIRS = new Set(['_owner']);

const fail = (m) => { console.error('失敗：' + m); process.exit(1); };
const count = (s, sub) => s.split(sub).length - 1;
function replaceOnce(s, from, to, label) {
  const n = count(s, from);
  if (n !== 1) fail(`${label}：預期 1 處，實際 ${n} 處`);
  return s.split(from).join(to);
}

/* ---------- 頁尾：從 watch.html 原樣取（會員看課區的同類頁） ---------- */
const watch = fs.readFileSync(path.join(ROOT, 'watch.html'), 'utf8').replace(/\r\n/g, '\n');
function between(s, a, b, label) {
  const i = s.indexOf(a); if (i < 0) fail('watch.html 找不到 ' + label);
  const j = s.indexOf(b, i + a.length); if (j < 0) fail('watch.html 找不到 ' + label + ' 結尾');
  return s.slice(i, j + b.length);
}
const FOOT_CSS = between(watch, '  /* ── 社群追蹤按鈕（頁尾）── */', '.sb-social{padding:0 14px 20px;}}', '頁尾 CSS');
const FOOT_HTML = between(watch, '<div class="sb-social sb-alone">', '© 2021 強腦力 SkyBraining LLC・skybraining.com・Sky強腦力media</div>', '頁尾 HTML');
const FOOT_JS = between(watch, '<script>\n/* 社群按鈕點擊 → GA4', '</script>', '頁尾 GA 腳本');
const GA_HEAD = between(watch, '<!-- Google tag (gtag.js) -->', '</script>', 'GA4');

const GATE_CSS = `<style id="sbx-css">
.sbx-out{margin-left:auto;flex:none;font-size:14px;color:var(--ink-soft);text-decoration:none;font-weight:500;}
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
@media(prefers-reduced-motion:reduce){.cf-ov{animation:none}}
${FOOT_CSS.replace(/^ {2}/gm, '')}
</style>`;

const GATE_HTML = `<div id="sbx-gate" class="sbx-gate"><div class="sbx-state"><div class="sbx-spin"></div>確認觀看權限中…</div><noscript><p class="sbx-state">請開啟瀏覽器的 JavaScript 才能看課。</p></noscript></div>`;

// 判斷方式照 member.html／watch.html：getSession 沒登入→login.html?next=；member_course_ids() 拿本人（會員編號底下）開通的課，
// RPC 出錯才退回查自己看得到的 enrollments（RLS 只回本人）。這門課還沒有資料列也照樣能判斷（只看開通紀錄，不讀 courses）。
const GATE_JS = `<script type="module">
const COURSE_ID=${JSON.stringify(COURSE_ID)},GIFT=${JSON.stringify(GIFT)};
const gate=document.getElementById('sbx-gate'),lab=document.getElementById('sbx-lab');
const LOCAL=/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname);
// 本機測試開關（localStorage sbx_lab_test = anon／nobuy／buy）：hostname 不是 localhost／127.0.0.1 一律無效
let TEST=null;
if(LOCAL){try{const q=new URLSearchParams(location.search);if(['anon','nobuy','buy'].includes(q.get('sbx_test')))localStorage.setItem('sbx_lab_test',q.get('sbx_test'));if(q.get('sbx_reset')==='1')localStorage.removeItem('sb_cf:local-test:'+COURSE_ID);TEST=localStorage.getItem('sbx_lab_test');}catch(e){}if(!['anon','nobuy','buy'].includes(TEST))TEST=null;}
if(TEST){const b=document.createElement('div');b.className='sbx-test';b.textContent='本機測試模式：'+TEST;document.body.appendChild(b);}
let sb=null;
const toLogin=()=>location.replace('/login.html?next='+encodeURIComponent(location.href));
// Vimeo 一律等門禁（和確認窗）過了才設 src，沒按確定不載入影片；fresh＝剛按確定，理論影片自動播
const open=(fresh)=>{gate.remove();lab.hidden=false;
  document.querySelectorAll('iframe[data-sbx-src]').forEach(f=>{let u=f.getAttribute('data-sbx-src');if(fresh&&f.closest('.theory-video'))u+='&autoplay=1';f.src=u;f.removeAttribute('data-sbx-src');});
  window.dispatchEvent(new Event('resize'));
  if(location.hash){const t=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(t)t.scrollIntoView();}};
// 退費規則「上課未超過六分之一」靠這份紀錄算（老闆 11-30／12-14）：理論頁、實戰頁各算一章，第一次打開要按「確定」才載入，按過就算上過。
// 寫入失敗也照樣讓學員看課，只在主控台留錯誤；本機記一份，同一台瀏覽器不會因為寫入失敗一直被問。本機測試模式只記在瀏覽器、不寫資料庫。
const UNIT=(()=>{const t=document.body.dataset.topic||'',p=document.body.dataset.page||'';return /^[a-z-]+$/.test(t)&&/^(theory|p[1-5])$/.test(p)?t+'/'+p:'';})();
const UNIT_TITLE=document.title.replace(/｜(${COURSE_NAME}|強腦力)/g,'');
const leave=()=>{let same=false;try{same=!!document.referrer&&new URL(document.referrer).origin===location.origin;}catch(e){}
  if(same&&history.length>1)history.back();else location.href='/${OUT_NAME}/'+document.body.dataset.topic+'/index.html';};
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
const unitGate=async(uid)=>{
  if(!UNIT)return open(false);
  const store='sb_cf:'+uid+':'+COURSE_ID;let keys=[];
  try{keys=JSON.parse(localStorage.getItem(store)||'[]');}catch(e){}
  if(!Array.isArray(keys))keys=[];
  if(keys.includes(UNIT))return open(false);
  if(!TEST){
    try{
      const {data,error}=await sb.from('lesson_confirms').select('chapter_key').eq('course_id',COURSE_ID).eq('chapter_key',UNIT);
      if(error)throw error;
      if(data&&data.length)return open(false);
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
  open(true);
};
const card=(ic,h,p,btns)=>{gate.innerHTML='<div class="sbx-lock"><div class="ic">'+ic+'</div><h2>'+h+'</h2><p>'+p+'</p><div class="sbx-btns">'+btns+'</div></div>';};
const deny=()=>card('🔒','這是《${COURSE_NAME}》學員內容','開通《${COURSE_NAME}》就能看。',
  '<a class="sbx-btn main" href="${INTRO_URL}">看《${COURSE_NAME}》介紹 →</a><a class="sbx-btn ghost" href="/member.html">回我的課程</a>');
const oops=()=>card('⚠️','暫時無法確認觀看權限','網路可能不穩，請重新整理再試一次。','<a class="sbx-btn ghost" href="/member.html">回我的課程</a>');
document.querySelectorAll('[data-sbx-logout]').forEach(a=>a.addEventListener('click',async e=>{
  e.preventDefault();
  if(TEST){try{localStorage.removeItem('sbx_lab_test');}catch(x){}}
  else if(sb){try{await sb.auth.signOut();}catch(x){}}
  location.href='/login.html';
}));
// 網路卡住時不讓學員一直看轉圈：20 秒還沒結果就先顯示「暫時無法確認」，之後結果回來照樣蓋過去
setTimeout(()=>{if(lab.hidden&&gate.isConnected&&!gate.querySelector('.sbx-lock')&&!document.querySelector('.cf-ov'))oops();},20000);
(async()=>{
  if(TEST){if(TEST==='anon')return toLogin();return TEST==='buy'?unitGate('local-test'):deny();}
  try{
    const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb=createClient('https://gfuqizxzihgydzyqywun.supabase.co','sb_publishable_4OkL-CDoS542x8odCTWbtQ_DzKR7dMv');
    const {data:{session}}=await sb.auth.getSession();
    if(!session)return toLogin();
    let ids=null;
    const {data:rpcIds,error:rpcErr}=await sb.rpc('member_course_ids');
    if(!rpcErr&&Array.isArray(rpcIds)){ids=rpcIds.map(x=>(x&&typeof x==='object')?x.member_course_ids:x);}
    else{
      const {data:enroll,error:eErr}=await sb.from('enrollments').select('course_id').eq('user_id',session.user.id);
      if(eErr)throw eErr;
      ids=(enroll||[]).map(e=>e.course_id);
    }
    const hit=(id)=>id===COURSE_ID||GIFT.some(g=>g.endsWith('*')?String(id).startsWith(g.slice(0,-1)):g===id);
    const owned=ids.some(hit);
    owned?unitGate(session.user.id):deny();
  }catch(e){oops();}
})();
</script>`;

// 要在課程站程式之前同步跑完，課程站綁影片事件（看完記已讀、續播位置）才綁得到換回來的 <video>。
// 線上 hostname 不是 localhost，整段直接跳過、不發任何請求。
const LOCAL_VIDEO_JS = `<script>(function(){if(!/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname))return;var on=false;
try{var x=new XMLHttpRequest();x.open('GET','/${OUT_NAME}/videos-local.json',false);x.send();on=x.status===200&&JSON.parse(x.responseText).videos===true;}catch(e){}
if(!on)return;document.querySelectorAll('[data-sbx-video]').forEach(function(d){var t=document.createElement('div');t.innerHTML=d.getAttribute('data-sbx-video');d.parentNode.replaceChild(t.firstChild,d);});})();</script>`;

/* ---------- 網址：全部改成 /<目的路徑>/ 開頭的絕對路徑＋明確 .html ---------- */
const BASE = 'https://lab.invalid/' + OUT_NAME + '/';
const known = new Set();
function absUrl(v, rel, ctx) {
  if (/^(#|https?:|data:|mailto:|tel:|\/\/)/i.test(v)) return v;
  if (v.startsWith('/')) fail(`${rel} ${ctx} 已是絕對路徑：${v}`);
  const u = new URL(v, BASE + rel.replace(/\\/g, '/'));
  let p = u.pathname;
  if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith('/' + OUT_NAME + '/')) fail(`${rel} ${ctx} 指到課程站外：${v}`);
  known.add(p);
  return p + u.search + u.hash;
}
function rewriteUrls(s, rel) {
  s = s.replace(/\b(href|src|poster)="([^"]*)"/g, (m, a, v) => `${a}="${absUrl(v, rel, a)}"`);
  s = s.replace(/\bsrcset="([^"]*)"/g, (m, v) => 'srcset="' + v.split(',').map((part) => {
    const [u, ...rest] = part.trim().split(/\s+/);
    return [absUrl(u, rel, 'srcset'), ...rest].join(' ');
  }).join(', ') + '"');
  s = s.replace(/\bdata-list="([^"]*)"/g, (m, v) => {
    const list = JSON.parse(v.replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    for (const it of list) if (it.url) it.url = absUrl(it.url, rel, 'data-list');
    return 'data-list="' + JSON.stringify(list).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"';
  });
  return s;
}

function transform(html, rel) {
  let s = html.replace(/\r\n/g, '\n');
  // 驗收用備註頁不帶上官網
  s = s.replace(/(<br>)?<a class="owner-link" href="[^"]*_owner\/[^"]*">[\s\S]*?<\/a>/g, '');
  if (/_owner\//.test(s)) fail(rel + ' 還有 _owner 連結');

  // 本機 mp4 一律先寫成課程站自己的「影片製作中」佔位（同 build.mjs videoTag 的 none 版），原本的 <video> 存在 data-sbx-video；
  // 只有在本機預覽、且 <目的路徑>/videos-local.json 說有帶影片時才換回 <video>。這樣進 git 的頁面跟預覽是同一份，線上不會連到不存在的 mp4。
  {
    const topic = (s.match(/<body data-topic="([a-z-]*)"/) || [])[1];
    const enc = (x) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    s = s.replace(/<div class="vid"><video [^>]*aria-label="([^"]*)"[^>]*>[\s\S]*?<\/video><\/div>/g, (m, label) => {
      if (!/src="(\.\.\/)?videos\//.test(m)) fail(rel + ' 有不認得的 <video>');
      videoSwapped++;
      const local = m.replace(/(src|poster)="(?:\.\.\/)?videos\//g, `$1="/${OUT_NAME}/videos/`);
      const cover = topic && fs.existsSync(path.join(SRC, 'images/1280', `skybraining-${topic}-cover.webp`)) ? `<img src="../images/1280/skybraining-${topic}-cover.webp" alt="" loading="lazy" decoding="async">` : '';
      return `<div class="vid vid-ph" role="img" aria-label="${label}：影片製作中" data-sbx-video="${enc(local)}">${cover}<span>影片製作中</span></div>`;
    });
    if (/<video|="(\.\.\/)?videos\//.test(s)) fail(rel + ' 還有沒換掉的本機 <video> 或 videos/ 連結');
  }
  if (!/<meta name="robots" content="noindex/.test(s)) s = replaceOnce(s, '<meta charset="UTF-8">', '<meta charset="UTF-8">\n<meta name="robots" content="noindex, nofollow">', rel + ' robots');
  s = replaceOnce(s, '<head>\n', '<head>\n' + GA_HEAD + '\n', rel + ' head');
  s = replaceOnce(s, '</head>', GATE_CSS + '\n</head>', rel + ' /head');

  s = rewriteUrls(s, rel);
  s = s.replace(/<iframe src="(https:\/\/player\.vimeo\.com\/video\/[^"]*)"/g, '<iframe data-sbx-src="$1"');
  if (/<iframe src=/.test(s)) fail(rel + ' 有沒認得的 iframe（不是 Vimeo），確認窗擋不住它');

  // 頁首：品牌回官網首頁、麵包屑前面接「我的課程」、右邊登出
  const hStart = s.indexOf('<header class="nav">'), hEnd = s.indexOf('</header>', hStart);
  if (hStart < 0 || hEnd < 0) fail(rel + ' 找不到 header.nav');
  let head = s.slice(hStart, hEnd + 9);
  head = head.replace(/<a class="brand" href="[^"]*">/, '<a class="brand" href="/">');
  const prefix = '<a href="/member.html">我的課程</a><span class="sep">›</span>';
  if (head.includes('<nav class="crumb"')) {
    // 課程站舊版第一層叫「課程首頁」，新版已直接寫課名；兩種都接「我的課程 ›」在最前面
    head = head.replace(/(<nav class="crumb" aria-label="你在這裡">)(<a href="[^"]*">)課程首頁(<\/a>)/, `$1$2${COURSE_NAME}$3`);
    head = head.replace('<nav class="crumb" aria-label="你在這裡">', '<nav class="crumb" aria-label="你在這裡">' + prefix);
    if (count(head, '/member.html') !== 1) fail(rel + ' 麵包屑改寫失敗');
  } else {
    head = head.replace('</a></div></header>', `</a><nav class="crumb" aria-label="你在這裡">${prefix}<span aria-current="page">${COURSE_NAME}</span></nav></div></header>`);
  }
  head = replaceOnce(head, '</div></header>', '<a class="sbx-out" href="/login.html" data-sbx-logout>登出</a></div></header>', rel + ' 登出');
  s = s.slice(0, hStart) + head + s.slice(hEnd + 9);

  // 教材包進 #sbx-lab（一開始就 hidden），門禁通過才打開
  const afterHead = s.indexOf('</header>') + 9;
  const mainEnd = s.lastIndexOf('</main>');
  const scriptAt = s.indexOf('<script', mainEnd);
  if (mainEnd < 0 || scriptAt < 0) fail(rel + ' 找不到 </main> 後的 script');
  s = s.slice(0, afterHead) + '\n' + GATE_HTML + '\n<div id="sbx-lab" hidden>' + s.slice(afterHead, scriptAt) + '</div>\n' + FOOT_HTML + '\n' + (s.includes('data-sbx-video=') ? LOCAL_VIDEO_JS + '\n' : '') + s.slice(scriptAt);
  s = replaceOnce(s, '</body>', FOOT_JS + '\n' + GATE_JS + '\n</body>', rel + ' /body');
  return s;
}

/* ---------- 產生 ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
const written = [];
let videoSwapped = 0, videoFiles = 0;
// 影片 3 GB：同一顆磁碟用硬連結（不佔空間、秒完成），不行才複製
function linkOrCopyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    const a = path.join(from, f), b = path.join(to, f);
    if (fs.statSync(a).isDirectory()) { linkOrCopyDir(a, b); continue; }
    try { fs.linkSync(a, b); } catch { fs.copyFileSync(a, b); }
    videoFiles++;
  }
}
(function walk(dir, rel) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f), r = rel ? rel + '/' + f : f;
    if (fs.statSync(p).isDirectory()) {
      if (SKIP_DIRS.has(f)) continue;
      if (f === 'images') { fs.cpSync(p, path.join(OUT, r), { recursive: true }); continue; }
      if (f === 'videos') { if (!NO_VIDEOS) linkOrCopyDir(p, path.join(OUT, r)); continue; }
      walk(p, r);
    } else if (f.endsWith('.html')) {
      const out = path.join(OUT, r);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, transform(fs.readFileSync(p, 'utf8'), r));
      written.push('/' + OUT_NAME + '/' + r);
    }
  }
})(SRC, '');

const missing = [...known].filter((p) => !fs.existsSync(path.join(ROOT, p)));
if (missing.length) fail('連到不存在的檔：\n' + missing.join('\n'));
const imgs = fs.existsSync(path.join(OUT, 'images')) ? fs.readdirSync(path.join(OUT, 'images'), { recursive: true }).filter((f) => /\.\w+$/.test(f)).length : 0;
const vimeo = written.reduce((n, w) => n + count(fs.readFileSync(path.join(ROOT, w), 'utf8'), 'https://player.vimeo.com/video/'), 0);
if (!NO_VIDEOS) {
  const lost = new Set();
  for (const w of written) for (const m of fs.readFileSync(path.join(ROOT, w), 'utf8').matchAll(/(?:src|poster)=&quot;(\/[^&]*)&quot;/g)) if (!fs.existsSync(path.join(ROOT, m[1]))) lost.add(m[1]);
  if (lost.size) fail('本機影片檔缺：\n' + [...lost].join('\n'));
}
// 給本機預覽看的開關檔（不進 git、不上線）
fs.writeFileSync(path.join(OUT, 'videos-local.json'), JSON.stringify({ videos: !NO_VIDEOS && videoFiles > 0 && videoSwapped > 0 }) + '\n');
console.log(`完成：${written.length} 頁、${imgs} 張圖 → ${OUT_NAME}/（站內連結 ${known.size} 個都存在）；來源 ${SRC}`);
console.log(`影片：Vimeo 內嵌 ${vimeo} 支；本機影片位 ${videoSwapped} 個（頁面一律寫成「影片製作中」佔位，本機有影片檔時預覽才換回）；` + (NO_VIDEOS ? '--no-videos：本機預覽也顯示佔位' : `本機影片檔 ${videoFiles} 個帶進 ${OUT_NAME}/videos/（不進 git），本機預覽會換回可播的影片`));
