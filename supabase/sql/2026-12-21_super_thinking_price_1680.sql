-- ============================================================
-- 強腦力：《瘋狂心智圖》改價 NT$7,800 → NT$1,680（T864 稿，2026-12-21 T1490 沿用；老闆 12-21「1680沒錯直接上線」）
-- 2026-12-21 以公開 key 唯讀查過：super-thinking 目前 price = 7800，表與欄位跟 11-22 稿一致
--
-- 為什麼要跑：結帳頁顯示的金額與實際扣款（pay-create）都讀 courses 表的 price，
--   網頁上的 1,680 只是文字；不跑這支，結帳仍會收 7,800。
-- 時機：跟網頁上線同一時間跑（先推網頁、確認上線後立刻跑第 2 段），避免頁面寫 1,680 卻收 7,800。
-- 怎麼貼：Supabase → SQL Editor → New query → 一段一段貼上 → Run。
-- 可以重複執行：第 2 段只在目前還是 7800 時才改。
-- ============================================================

-- 1. 只讀：看現在的價格與這門課的訂單（不會改任何東西）
select id, name, price, is_published from public.courses where id = 'super-thinking';

select status, amount, count(*) as 筆數, min(created_at) as 最早, max(created_at) as 最晚
  from public.orders
 where course_id = 'super-thinking'
 group by status, amount
 order by status, amount;

-- 還沒付款的待付訂單（改價後這些人若回去付款，仍會照當初建立時的金額 7,800 扣款）
select id, amount, provider, status, created_at
  from public.orders
 where course_id = 'super-thinking' and status = 'pending'
 order by created_at desc
 limit 20;

-- 2. 改價（上線時跑這段）
update public.courses
   set price = 1680
 where id = 'super-thinking' and price = 7800;

-- 3. 驗證：應看到 price = 1680
select id, name, price from public.courses where id = 'super-thinking';

-- 還原：要退回 7,800 時，把下面兩行的註解拿掉單獨 Run
-- update public.courses set price = 7800
--  where id = 'super-thinking' and price = 1680;
