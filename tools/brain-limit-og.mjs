// 《腦力極限-初階課》分享圖：og-base 原圖裁 1200×630，用 headless Chrome 壓字（Noto Sans TC），存 og-course-brain-training-basic.jpg
// 用法（在網站根目錄）：node tools/brain-limit-og.mjs [og-base 原圖路徑]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/專案/線上課_六主題/tools/node_modules/sharp');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.argv[2] || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/outbox/SEO改善清單/2026-12-10_腦力極限初階課/圖/原圖/skybraining-brain-training-basic-og-base.png';
const TMP = process.env.OG_TMP || 'G:/_tmp/t1282/og';
const CHROME = process.env.CHROME || 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const LINES = { title: '腦力極限-初階課', spec: '6 堂課｜30 個實戰單元｜36 支影片' };
fs.mkdirSync(TMP, { recursive: true });
const bg = await sharp(SRC).resize(1200, 630, { fit: 'cover', position: 'right' }).png().toBuffer();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:#0b0a08 url(data:image/png;base64,${bg.toString('base64')}) center/cover no-repeat;font-family:"Noto Sans TC",sans-serif;color:#fff}
.box{position:absolute;left:72px;top:0;bottom:0;width:600px;display:flex;flex-direction:column;justify-content:center}
.brand{font-weight:900;font-size:30px;letter-spacing:2px;color:#F5D27A;margin-bottom:18px}
#title{font-weight:900;font-size:78px;line-height:1.15;background:linear-gradient(180deg,#FFF3C9,#E7B85A);-webkit-background-clip:text;color:transparent;text-shadow:0 4px 30px rgba(0,0,0,.35)}
#spec{margin-top:22px;font-weight:700;font-size:30px;color:#F3ECDD}
.rule{width:120px;height:4px;border-radius:2px;background:linear-gradient(90deg,#F5D27A,#B8862B);margin-top:26px}
</style></head><body><div class="box"><div class="brand">強腦力 SkyBraining</div><div id="title">${esc(LINES.title)}</div><div id="spec">${esc(LINES.spec)}</div><div class="rule"></div></div></body></html>`;
fs.writeFileSync(path.join(TMP, 'og.html'), html);

const CPORT = 9495;
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${TMP}/profile`, `--remote-debugging-port=${CPORT}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${CPORT}/json/list`)).json(); break; } catch { await sleep(300); } }
  const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = {};
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'file:///' + path.join(TMP, 'og.html').replace(/\\/g, '/') });
  await sleep(1500);
  const got = (await send('Runtime.evaluate', { returnByValue: true, expression: `({title:document.getElementById('title').textContent,spec:document.getElementById('spec').textContent,font:document.fonts.check('900 78px "Noto Sans TC"')})` })).result.result.value;
  // 逐字核：畫面上的字要跟 LINES 一字不差
  if (got.title !== LINES.title || got.spec !== LINES.spec) throw new Error('壓字不一致：' + JSON.stringify(got));
  const sh = await send('Page.captureScreenshot', { format: 'png' });
  await sharp(Buffer.from(sh.result.data, 'base64')).jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(ROOT, 'og-course-brain-training-basic.jpg'));
  console.log('og-course-brain-training-basic.jpg 1200×630；逐字核相符', JSON.stringify(got));
} finally { try { process.kill(chrome.pid); } catch {} }
process.exit(0);
