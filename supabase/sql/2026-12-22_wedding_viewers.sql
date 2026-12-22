-- ============================================================
-- 婚禮出席回覆：「可以看名單的人」（T1519，2026-12-22）
--
-- 做什麼：讓老闆指定的人（家人、婚顧等，不是管理員）用自己的帳號登入
--         skybraining.com/wedding-list.html，唯讀看婚禮出席回覆名單。
--         名單在後台 admin-wedding.html 的「可以看名單的人」新增、移除。
--
-- 怎麼貼：Supabase → SQL Editor → New query → 整段貼上 → Run。
--         看到「Success. No rows returned」就完成了。可以重複執行，不刪資料。
-- 前提：admins.sql、2026-11-29_wedding_rsvps.sql 已經跑過
--       （public.is_admin() 與 public.wedding_rsvps 都存在；後台婚禮回覆頁能看到名單就代表跑過了）。
--
-- Email 比對怎麼運作：
--   對方用網站既有的登入（Google、Email＋密碼、LINE）登入，資料庫拿「登入帳號的 Email」小寫比對名單。
--   只認「已驗證」的 Email（auth.users.email_confirmed_at 有值）：Google 一定有；Email 註冊要點過確認信；
--   LINE 登入若 LINE 沒給 Email，帳號會是 @members.skybraining.com 的代填信箱，對不到名單——請對方改用 Google 或 Email 登入。
--
-- 權限：
--   名單內的人（已登入、Email 已驗證）→ 只能「看」婚禮回覆，不能新增、修改、刪除；
--     也看不到「可以看名單的人」這張表，看不到後台其他東西。
--   管理員（is_admin）→ 婚禮回覆照舊只能看；「可以看名單的人」可以看、新增、移除。
--   既有的婚禮回覆政策（任何人可新增回覆、管理員可看）不動，只多加一條「看」的政策。
--
-- 怎麼退回（只拿掉這次加的東西，婚禮回覆資料不受影響）：
--   drop policy if exists wedding_rsvps_viewer_select on public.wedding_rsvps;
--   drop function if exists public.is_wedding_viewer();
--   drop table if exists public.wedding_viewers;
--   drop function if exists public.wedding_viewers_fill();
-- ============================================================

-- 1) 名單 --------------------------------------------------------
create table if not exists public.wedding_viewers (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (email = lower(btrim(email)) and position('@' in email) > 1 and char_length(email) <= 254),
  note        text check (note is null or char_length(note) <= 100),
  created_at  timestamptz not null default now(),
  created_by  text,
  constraint wedding_viewers_email_key unique (email)
);
alter table public.wedding_viewers enable row level security;

-- 新增時：Email 一律轉小寫去空白；建立時間、建立者由資料庫自己填（前端塞不進來）
create or replace function public.wedding_viewers_fill()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $fn$
begin
  new.email      := lower(btrim(new.email));
  new.note       := nullif(btrim(coalesce(new.note, '')), '');
  new.created_at := now();
  new.created_by := (select coalesce(lower(u.email), auth.uid()::text) from auth.users u where u.id = auth.uid());
  return new;
end;
$fn$;

drop trigger if exists wedding_viewers_fill_trg on public.wedding_viewers;
create trigger wedding_viewers_fill_trg
  before insert on public.wedding_viewers
  for each row execute function public.wedding_viewers_fill();

-- 2) 判斷登入者是不是名單內的人（只認已驗證的 Email） -----------------
create or replace function public.is_wedding_viewer()
returns boolean
language sql
security definer
stable
set search_path = public, auth
as $fn$
  select coalesce((
    select true
      from auth.users u
      join public.wedding_viewers v on v.email = lower(u.email)
     where u.id = auth.uid()
       and u.email_confirmed_at is not null
     limit 1
  ), false);
$fn$;

revoke all on function public.is_wedding_viewer()     from public, anon;
grant execute on function public.is_wedding_viewer()  to authenticated;
revoke all on function public.wedding_viewers_fill()  from public, anon, authenticated;

-- 3) 名單表權限：只有管理員能看、新增、移除（不開修改，要改備註就移除再新增）
revoke all on public.wedding_viewers from anon, authenticated;
grant select, delete on public.wedding_viewers to authenticated;
grant insert (email, note) on public.wedding_viewers to authenticated;

drop policy if exists wedding_viewers_admin_select on public.wedding_viewers;
create policy wedding_viewers_admin_select on public.wedding_viewers
  for select to authenticated
  using ( coalesce(public.is_admin(), false) );

drop policy if exists wedding_viewers_admin_insert on public.wedding_viewers;
create policy wedding_viewers_admin_insert on public.wedding_viewers
  for insert to authenticated
  with check ( coalesce(public.is_admin(), false) );

drop policy if exists wedding_viewers_admin_delete on public.wedding_viewers;
create policy wedding_viewers_admin_delete on public.wedding_viewers
  for delete to authenticated
  using ( coalesce(public.is_admin(), false) );

-- 4) 婚禮回覆：多一條「看」的政策（管理員或名單內的人）。
--    既有的 wedding_rsvps_public_insert、wedding_rsvps_admin_select 不動；
--    select 權限 2026-11-29 已經給 authenticated，這裡不再加任何新增、修改、刪除權限。
drop policy if exists wedding_rsvps_viewer_select on public.wedding_rsvps;
create policy wedding_rsvps_viewer_select on public.wedding_rsvps
  for select to authenticated
  using ( coalesce(public.is_admin(), false) or coalesce(public.is_wedding_viewer(), false) );

-- ============================================================
-- 驗證（只讀，可另外貼一次 Run 看結果；不會改任何資料）
-- 應該看到：
--   第一段：wedding_rsvps 三條政策（public_insert、admin_select、viewer_select），wedding_viewers 三條（admin_select／insert／delete）。
--   第二段：authenticated 對 wedding_rsvps 只有 SELECT（新增是欄位權限，不在這段）；對 wedding_viewers 有 SELECT、DELETE。
-- ------------------------------------------------------------
-- select tablename, policyname, cmd, roles from pg_policies
--   where schemaname = 'public' and tablename in ('wedding_rsvps', 'wedding_viewers') order by 1, 2;
-- select table_name, grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name in ('wedding_rsvps', 'wedding_viewers')
--     and grantee in ('anon', 'authenticated') order by 1, 2, 3;
-- select * from public.wedding_viewers order by created_at;
-- ============================================================
