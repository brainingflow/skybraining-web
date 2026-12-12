// 首頁三選一《腦力極限-初階課》卡封面：照《過目不忘》《10 倍聯想力》封面的版式（右側小字＋金色襯線大字課名＋分隔線、左下品牌字），
// 底圖用 og-base 左右翻轉（物件在左、右邊留字），headless Chrome 壓字、逐字核，存 1600×840 與 800×420 webp。
// 用法（在網站根目錄）：node tools/brain-limit-cover.mjs [底圖路徑]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/專案/線上課_六主題/tools/node_modules/sharp');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.argv[2] || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/outbox/SEO改善清單/2026-12-10_腦力極限初階課/圖/原圖/skybraining-brain-training-basic-og-base.png';
const TMP = process.env.COVER_TMP || 'G:/_tmp/t1282/cover';
const CHROME = process.env.CHROME || 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const LINES = { kicker: '線上課程・腦力訓練', title: '《腦力極限-初階課》', brand: '強腦力 SkyBraining' };
fs.mkdirSync(TMP, { recursive: true });
const bg = await sharp(SRC).flop().resize(1600, 840, { fit: 'cover', position: 'left' }).png().toBuffer();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1600px;height:840px;overflow:hidden}
body{background:#0b0a08 url(data:image/png;base64,${bg.toString('base64')}) center/cover no-repeat}
.box{position:absolute;left:700px;right:40px;top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
#kicker{font-family:"Noto Sans TC",sans-serif;font-weight:700;font-size:34px;letter-spacing:8px;color:#E7C27A}
#title{margin-top:26px;font-family:"Noto Serif TC",serif;font-weight:900;font-size:86px;line-height:1.1;white-space:nowrap;background:linear-gradient(180deg,#FFF1C2 0%,#F2CB74 45%,#C8922E 100%);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 4px 18px rgba(0,0,0,.45))}
.rule{margin-top:34px;width:660px;height:2px;background:linear-gradient(90deg,rgba(231,194,122,0),#E7C27A 25%,#E7C27A 75%,rgba(231,194,122,0));position:relative}
.rule::after{content:"";position:absolute;left:50%;top:-7px;width:14px;height:14px;background:#E7C27A;transform:translateX(-50%) rotate(45deg)}
#brand{position:absolute;left:46px;bottom:30px;font-family:"Noto Sans TC",sans-serif;font-weight:900;font-size:30px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#brand b{color:#F5D27A;font-weight:900}
</style></head><body><div class="box"><div id="kicker">${esc(LINES.kicker)}</div><div id="title">${esc(LINES.title)}</div><div class="rule"></div></div><div id="brand">強腦力 <b>SkyBraining</b></div></body></html>`;
fs.writeFileSync(path.join(TMP, 'cover.html'), html);

const CPORT = 9496;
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 840, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'file:///' + path.join(TMP, 'cover.html').replace(/\\/g, '/') });
  await sleep(1500);
  const got = (await send('Runtime.evaluate', { returnByValue: true, expression: `({kicker:document.getElementById('kicker').textContent,title:document.getElementById('title').textContent,brand:document.getElementById('brand').textContent,tw:document.getElementById('title').getBoundingClientRect().width,serif:document.fonts.check('900 86px "Noto Serif TC"')})` })).result.result.value;
  if (got.kicker !== LINES.kicker || got.title !== LINES.title || got.brand !== LINES.brand) throw new Error('壓字不一致：' + JSON.stringify(got));
  if (got.tw > 860) throw new Error('課名太寬：' + got.tw);
  const sh = await send('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(sh.result.data, 'base64');
  await sharp(buf).webp({ quality: 84 }).toFile(path.join(ROOT, 'skybraining-brain-training-basic-cover.webp'));
  await sharp(buf).resize(800, 420).webp({ quality: 84 }).toFile(path.join(ROOT, 'skybraining-brain-training-basic-cover-800.webp'));
  console.log('skybraining-brain-training-basic-cover.webp 1600×840、-800.webp；逐字核相符', JSON.stringify(got));
} finally { try { process.kill(chrome.pid); } catch {} }
process.exit(0);
