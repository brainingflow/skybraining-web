// 《腦力極限-初階課》介紹頁與首頁卡的圖：原圖 PNG → 站內 webp（多尺寸）。圖到了或換圖，重跑這一支就好。
// 用法（在網站根目錄）：node tools/brain-limit-images.cjs [介紹頁原圖資料夾] [課程封面原圖資料夾] [步驟截圖資料夾]
// 需要 sharp：沿用課程站工具的 node_modules（SHARP_PATH 可覆寫）。
const fs = require('fs');
const path = require('path');
const sharp = require(process.env.SHARP_PATH || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/專案/線上課_六主題/tools/node_modules/sharp');

const ROOT = path.resolve(__dirname, '..');
const PAGE_SRC = process.argv[2] || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/outbox/SEO改善清單/2026-12-10_腦力極限初階課/圖/原圖';
const COVER_SRC = process.argv[3] || 'G:/SKY強腦力網頁專案Claude/指揮部/AI群/outbox/教材/理論實戰講解/圖/原圖';
const STEP_SRC = process.argv[4] || 'G:/_tmp/t1282/steps';
const P = 'skybraining-brain-training-basic';
const TOPICS = ['association-memory', 'memory-power', 'creativity', 'association-power', 'fishbone-diagram', 'game-theory'];

const jobs = [];
const out = (name) => path.join(ROOT, name);
async function make(src, name, w, h, opt = {}) {
  if (!fs.existsSync(src)) { jobs.push(`缺原圖：${src}`); return; }
  let img = sharp(src);
  if (opt.extract) img = img.extract(opt.extract);
  await img.resize(w, h, { fit: 'cover', position: opt.position || 'centre' }).webp({ quality: opt.q || 82 }).toFile(out(name));
  jobs.push(`${name} ${w}×${h}`);
}

(async () => {
  const hero = path.join(PAGE_SRC, `${P}-hero-a.png`);
  await make(hero, `${P}-hero.webp`, 1600, 900);
  await make(hero, `${P}-hero-960.webp`, 960, 540);
  // 手機首屏的橫條：原圖左 45% 是留給字的空白，只取右邊物件那一塊
  if (fs.existsSync(hero)) {
    const m = await sharp(hero).metadata();
    const x = Math.round(m.width * 0.4), w = m.width - x, h = Math.round(w / 2);
    await make(hero, `${P}-hero-m.webp`, 800, 400, { extract: { left: x, top: Math.round((m.height - h) / 2), width: w, height: h } });
  }
  const cover = path.join(PAGE_SRC, `${P}-cover.png`);
  await make(cover, `${P}-cover.webp`, 1600, 840);
  await make(cover, `${P}-cover-800.webp`, 800, 420);
  const who = path.join(PAGE_SRC, `${P}-who.png`);
  await make(who, `${P}-who.webp`, 1200, 900);
  await make(who, `${P}-who-600.webp`, 600, 450);
  for (const t of TOPICS) {
    const s = path.join(COVER_SRC, `skybraining-${t}-cover.png`);
    await make(s, `skybraining-${t}-cover.webp`, 1200, 800);
    await make(s, `skybraining-${t}-cover-600.webp`, 600, 400);
  }
  for (const [i, n] of [[1, 'watch'], [2, 'practice'], [3, 'answer']]) {
    const s = path.join(STEP_SRC, `step-${i}.png`);
    await make(s, `${P}-step-${i}-${n}.webp`, 1280, 800, { q: 85, position: 'top' });
    await make(s, `${P}-step-${i}-${n}-640.webp`, 640, 400, { q: 85, position: 'top' });
  }
  console.log(jobs.join('\n'));
  if (jobs.some((j) => j.startsWith('缺'))) process.exitCode = 2;
})();
