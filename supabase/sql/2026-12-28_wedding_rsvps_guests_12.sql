-- ============================================================
-- 婚禮喜帖：出席人數上限 6 人改成 12 人（T1753，2026-12-28）
--
-- 做什麼：讓 skybraining.com/wedding 表單選 7～12 人的回覆存得進來。
--         還沒執行這支之前，資料庫只收 1～6 人，選 7 人以上會送出失敗。
--
-- 只改這一條：wedding_rsvps 的「人數」檢查規則。
--         素食、兒童座椅、姓名等其他規則、權限、已經收到的回覆都不動。
--
-- 怎麼貼：Supabase → SQL Editor → New query → 整段貼上 → Run。
--         看到「Success. No rows returned」就完成了。可以重複執行。
-- 順序：先執行這支，再讓新版表單上線。
--
-- 怎麼退回：看最下面「退回」那一段。
-- ============================================================

-- 包成一個交易：萬一新增規則失敗，舊規則會原封不動留著
begin;

-- 不克出席一律 0 人；要來的 1～12 人（含自己）
alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_guests_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_guests_chk
  check ( (attend = 'no' and guests = 0) or (attend <> 'no' and guests between 1 and 12) );

commit;

-- ============================================================
-- 驗證（只讀，可另外貼一次 Run；結果裡應該看到 12）
-- select pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'public.wedding_rsvps'::regclass and conname = 'wedding_rsvps_guests_chk';
--
-- 退回（改回最多 6 人；只要已經有 7 人以上的回覆，這段會報錯、不會改到任何東西）：
-- begin;
-- alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_guests_chk;
-- alter table public.wedding_rsvps add  constraint wedding_rsvps_guests_chk
--   check ( (attend = 'no' and guests = 0) or (attend <> 'no' and guests between 1 and 6) );
-- commit;
-- ============================================================
