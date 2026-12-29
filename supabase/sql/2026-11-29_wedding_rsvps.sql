-- ============================================================
-- 婚禮喜帖：出席回覆名單（T965，2026-11-29）
--
-- 做什麼：給 skybraining.com/wedding 的「出席回覆」表單存名單。
--         後台 admin-wedding.html 看名單、統計人數、匯出 CSV 排桌。
--
-- 這張表跟強腦力的學員資料（courses、orders、members、enrollments、
-- simple_signups、funv_applications 等）完全分開，不互相參照、不共用欄位。
--
-- 怎麼貼：Supabase → SQL Editor → New query → 整段貼上 → Run。
--         看到「Success. No rows returned」就完成了。可以重複執行，不刪資料。
-- 前提：admins.sql 已經跑過（public.is_admin() 存在；後台能登入就代表跑過了）。
--
-- 權限：
--   沒登入的人（anon）、一般會員 → 只能「新增」回覆，
--     看不到、改不了、刪不掉任何一筆（包含自己剛送出的）。
--   管理員（is_admin）→ 只能看全部（要刪錯誤資料請在 Table Editor 手動刪）。
-- ============================================================

create table if not exists public.wedding_rsvps (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  attend      text not null,
  name        text not null,
  relation    text,
  guests      int  not null default 0,
  phone       text,
  vegetarian  int  not null default 0,
  child_seats int  not null default 0,
  message     text
);

-- check 用 drop + add，重複執行也會更新成最新的規則
alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_attend_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_attend_chk
  check ( attend in ('both','ceremony','banquet','no') );

alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_name_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_name_chk
  check ( char_length(btrim(name)) between 1 and 40 );

alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_relation_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_relation_chk
  check ( relation is null or relation in ('麟翔親友','亭儀親友','共同好友','教會好友') );

-- 不克出席一律 0 人；要來的 1～12 人（含自己）
alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_guests_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_guests_chk
  check ( (attend = 'no' and guests = 0) or (attend <> 'no' and guests between 1 and 12) );

alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_phone_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_phone_chk
  check ( phone is null or char_length(phone) <= 30 );

alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_meal_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_meal_chk
  check ( vegetarian between 0 and 4 and child_seats between 0 and 2 and vegetarian <= guests );

alter table public.wedding_rsvps drop constraint if exists wedding_rsvps_message_chk;
alter table public.wedding_rsvps add  constraint wedding_rsvps_message_chk
  check ( message is null or char_length(message) <= 500 );

create index if not exists wedding_rsvps_created_idx on public.wedding_rsvps(created_at desc);

alter table public.wedding_rsvps enable row level security;

-- Supabase 預設把 public 新表的全部權限給 anon／authenticated，先全部收回再只開需要的：
-- 新增只開表單那幾欄（id、created_at 由資料庫自己填，塞不進來）；
-- 讀取只給 authenticated，再由下面的 RLS 限定管理員；不開 update、delete。
revoke all on public.wedding_rsvps from anon, authenticated;
grant insert (attend, name, relation, guests, phone, vegetarian, child_seats, message)
  on public.wedding_rsvps to anon, authenticated;
grant select on public.wedding_rsvps to authenticated;

drop policy if exists wedding_rsvps_public_insert on public.wedding_rsvps;
create policy wedding_rsvps_public_insert on public.wedding_rsvps
  for insert to anon, authenticated
  with check ( true );

drop policy if exists wedding_rsvps_admin_select on public.wedding_rsvps;
create policy wedding_rsvps_admin_select on public.wedding_rsvps
  for select to authenticated
  using ( coalesce(public.is_admin(), false) );

-- ============================================================
-- 驗證（只讀，可另外貼一次 Run 看結果；不會改任何資料）
-- 應該看到：rls_on = true；政策兩條（insert 給 anon/authenticated、select 給 authenticated）；
--           第三段只會有 authenticated SELECT 一列（新增是「欄位權限」，不在這段）；
--           第四段 anon INSERT 8 欄、authenticated INSERT 8 欄（另有 SELECT 10 欄）。
-- ------------------------------------------------------------
-- select relrowsecurity as rls_on from pg_class where oid = 'public.wedding_rsvps'::regclass;
-- select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = 'wedding_rsvps';
-- select grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'wedding_rsvps' and grantee in ('anon','authenticated');
-- select grantee, privilege_type, count(*) as cols from information_schema.column_privileges
--   where table_schema = 'public' and table_name = 'wedding_rsvps' and grantee in ('anon','authenticated')
--   group by 1, 2 order by 1, 2;
--
-- 還原（整張表連資料一起刪掉，確定不要了才執行；執行前先在後台匯出 CSV 備份）：
-- drop table if exists public.wedding_rsvps;
-- ============================================================
