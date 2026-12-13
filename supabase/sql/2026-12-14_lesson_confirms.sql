-- ============================================================
-- 強腦力：看課「衝啊！繼續下一章！」確認紀錄（T1377，2026-12-14）
--
-- 為什麼：線上課退費規則「購買日起 7 天內、上課未超過六分之一可提出退費」。
--   老闆 11-30／12-14 定：每一章打開前跳確認窗，學生按「確定」才載入那一章，
--   按過確定就算上過那一章；六分之一＝按過確定的章數 ÷ 該課總章數。
--
-- 做什麼：
--   1) 建 lesson_confirms 表：誰（會員）、哪門課、哪一章、什麼時候按了確定。
--      同一個帳號同一門課同一章只留第一筆（重按不重複、時間不會被改掉）。
--   2) 建 lesson_chapter_totals 表：總章數不在 courses.episodes 裡的課，在這裡寫總章數。
--      目前只有《腦力極限-初階課》（6 堂 × 理論 1 ＋ 實戰 5 ＝ 36 章，教室在 /brain-limit/）。
--   3) 函式 lesson_course_total(課程代號)：回傳該課總章數。
--   4) 後台函式 admin_lesson_progress(會員編號, 課程代號)：某會員某課已確認幾章／總章數／有沒有超過六分之一。
--
-- 怎麼貼：Supabase → SQL Editor → New query → 整段貼上 → Run。看到「Success」就完成。
--         可以重複執行，不刪資料、不改任何既有表。
-- 前提：admins.sql、member_ids.sql 已經跑過（public.is_admin()、public.member_accounts、public.members 存在）。
--
-- 權限（RLS）：
--   學員（登入）→ 只能新增「自己」的紀錄、只讀得到自己會員編號底下的紀錄；不能改、不能刪。
--   沒登入 → 什麼都看不到、寫不進去。
--   管理員（is_admin）→ 讀得到全部；同樣不能從網站改或刪（要更正請在 SQL Editor 由老闆親手做）。
--
-- 章節代號（chapter_key）怎麼編：
--   watch.html 的課：第幾章-第幾個單元，跟學員在單元列看到的編號一樣（例 1-1、2-3）；
--                    舊格式分集課是「第幾課-第幾部分」或「第幾課」；沒有分集的單一影片課是「1」。
--   《腦力極限-初階課》：主題/頁（例 creativity/theory、creativity/p1）。
--
-- 驗收用查詢（Run 完可以貼這幾行看）：
--   select * from public.lesson_course_total('brain-limit-basic');            -- 應該是 36
--   select * from public.admin_lesson_progress(null, 'super-memory');         -- 全部會員《過目不忘》的進度
--   select * from public.admin_lesson_progress('M00012', null);               -- 某位會員所有課的進度
-- ============================================================

-- 1) 確認紀錄 --------------------------------------------------
create table if not exists public.lesson_confirms (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid(),  -- 不接 auth.users 的連動刪除：帳號刪了，退費要查的紀錄仍留著
  member_no     text,
  course_id     text not null check (char_length(course_id) between 1 and 64),
  chapter_key   text not null check (char_length(chapter_key) between 1 and 64),
  chapter_title text check (chapter_title is null or char_length(chapter_title) <= 200),
  confirmed_at  timestamptz not null default now(),
  constraint lesson_confirms_once unique (user_id, course_id, chapter_key)
);

create index if not exists lesson_confirms_member_idx on public.lesson_confirms (member_no, course_id);
create index if not exists lesson_confirms_course_idx on public.lesson_confirms (course_id, user_id);

alter table public.lesson_confirms enable row level security;

-- 時間一律用資料庫的現在時間、帳號一律是登入者、會員編號由資料庫自己對，前端送什麼都蓋掉
create or replace function public.lesson_confirms_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  new.user_id      := auth.uid();
  new.confirmed_at := now();
  select ma.member_no into new.member_no from public.member_accounts ma where ma.user_id = new.user_id;
  return new;
end;
$fn$;

drop trigger if exists lesson_confirms_stamp on public.lesson_confirms;
create trigger lesson_confirms_stamp
  before insert on public.lesson_confirms
  for each row execute function public.lesson_confirms_stamp();

-- Supabase 預設把 public 新表的全部權限給 anon／authenticated，先收回再只開需要的
revoke all on public.lesson_confirms from anon, authenticated;
grant select on public.lesson_confirms to authenticated;
grant insert (course_id, chapter_key, chapter_title) on public.lesson_confirms to authenticated;

drop policy if exists lesson_confirms_insert_self on public.lesson_confirms;
create policy lesson_confirms_insert_self on public.lesson_confirms
  for insert to authenticated
  with check ( auth.uid() is not null and user_id = auth.uid() );

-- 同一個會員編號底下的帳號（Email／Google／LINE）看得到彼此的紀錄，換帳號登入不會再跳已確認的章
drop policy if exists lesson_confirms_read_self on public.lesson_confirms;
create policy lesson_confirms_read_self on public.lesson_confirms
  for select to authenticated
  using ( user_id in (select public.member_user_ids()) );

drop policy if exists lesson_confirms_admin_read on public.lesson_confirms;
create policy lesson_confirms_admin_read on public.lesson_confirms
  for select to authenticated
  using ( public.is_admin() );
-- 沒有 update、delete 的 policy，也沒有 grant：學員和網站後台都改不了、刪不了。

-- 2) 總章數（不在 courses.episodes 裡的課） ---------------------
create table if not exists public.lesson_chapter_totals (
  course_id      text primary key,
  total_chapters integer not null check (total_chapters > 0),
  note           text,
  updated_at     timestamptz not null default now()
);
alter table public.lesson_chapter_totals enable row level security;
revoke all on public.lesson_chapter_totals from anon, authenticated;
grant select on public.lesson_chapter_totals to authenticated;
drop policy if exists lesson_chapter_totals_admin_read on public.lesson_chapter_totals;
create policy lesson_chapter_totals_admin_read on public.lesson_chapter_totals
  for select to authenticated
  using ( public.is_admin() );

insert into public.lesson_chapter_totals (course_id, total_chapters, note)
values ('brain-limit-basic', 36, '6 堂 × （理論 1 ＋ 實戰 5）；教室 /brain-limit/，章節代號 主題/theory、主題/p1～p5')
on conflict (course_id) do nothing;

-- 3) 某門課的總章數 --------------------------------------------
--   先看 lesson_chapter_totals；沒有就從 courses.episodes 算「學員點得開的單元」數，
--   算法跟 watch.html 一致：有 Vimeo ID 或本站簡報網址的才算，「即將上線」的不算；
--   已購學員看不到的「試看版」簡報（網址在 xxx-preview/ 的那種）也不算。
create or replace function public.lesson_course_total(p_course_id text)
returns integer
language plpgsql
security definer
stable
set search_path = public
as $fn$
declare
  v_total integer;
  v_ep    jsonb;
  v_vimeo text;
begin
  select t.total_chapters into v_total from public.lesson_chapter_totals t where t.course_id = p_course_id;
  if v_total is not null then return v_total; end if;

  select c.episodes::jsonb, c.vimeo_id into v_ep, v_vimeo from public.courses c where c.id = p_course_id;

  if v_ep is not null and jsonb_typeof(v_ep) = 'object' and (v_ep->>'v') = '2' and jsonb_typeof(v_ep->'chapters') = 'array' then
    select count(*) into v_total
      from jsonb_array_elements(v_ep->'chapters') ch,
           jsonb_array_elements(coalesce(ch->'lessons', '[]'::jsonb)) ls
     where ( btrim(coalesce(ls->>'vimeo_id', '')) <> ''
             or (ls->>'type' = 'html' and btrim(coalesce(ls->>'html_url', '')) <> '') )
       and not ( ls->>'type' = 'html' and (ls->>'preview') = 'true'
                 and coalesce(ls->>'html_url', '') like '%-preview/%' );
    return v_total;
  end if;

  if v_ep is not null and jsonb_typeof(v_ep) = 'array' and jsonb_array_length(v_ep) > 0 then
    select coalesce(sum(
             case when jsonb_typeof(ep->'parts') = 'array' and jsonb_array_length(ep->'parts') > 0
                  then (select count(*) from jsonb_array_elements(ep->'parts') pt where btrim(coalesce(pt->>'vimeo_id', '')) <> '')
                  else case when btrim(coalesce(ep->>'vimeo_id', '')) <> '' then 1 else 0 end
             end), 0)::integer
      into v_total
      from jsonb_array_elements(v_ep) ep;
    return v_total;
  end if;

  if btrim(coalesce(v_vimeo, '')) <> '' then return 1; end if;
  return 0;
end;
$fn$;

-- Postgres 預設把函式執行權給 PUBLIC（沒登入的 anon 也算），只收回 anon 不夠，要連 PUBLIC 一起收
revoke execute on function public.lesson_course_total(text) from public, anon;
grant execute on function public.lesson_course_total(text) to authenticated;

-- 4) 後台：某會員某課的上課進度 ---------------------------------
--   兩個參數都可以留 null（＝全部）。over_one_sixth＝已確認章數 ÷ 總章數 是否「超過」六分之一
--   （剛好六分之一不算超過，例：36 章確認 6 章＝剛好六分之一，false；7 章＝true）。
create or replace function public.admin_lesson_progress(p_member_no text default null, p_course_id text default null)
returns table(
  member_no          text,
  primary_email      text,
  course_id          text,
  confirmed_chapters bigint,
  total_chapters     integer,
  over_one_sixth     boolean,
  first_confirmed_at timestamptz,
  last_confirmed_at  timestamptz
)
language plpgsql
security definer
stable
set search_path = public
as $fn$
begin
  if not public.is_admin() then raise exception '沒有權限：僅限管理員'; end if;
  return query
  with r as (
    select coalesce(lc.member_no, ma.member_no, 'uid:' || lc.user_id::text) as mno,
           lc.course_id as cid, lc.chapter_key, lc.confirmed_at
      from public.lesson_confirms lc
      left join public.member_accounts ma on ma.user_id = lc.user_id
     where (p_course_id is null or lc.course_id = p_course_id)
  ), g as (
    select r.mno, r.cid,
           count(distinct r.chapter_key) as n,
           min(r.confirmed_at) as first_at,
           max(r.confirmed_at) as last_at
      from r
     where (p_member_no is null or r.mno = p_member_no)
     group by r.mno, r.cid
  )
  select g.mno, m.primary_email, g.cid, g.n,
         public.lesson_course_total(g.cid) as total,
         (public.lesson_course_total(g.cid) > 0 and g.n * 6 > public.lesson_course_total(g.cid)) as over_sixth,
         g.first_at, g.last_at
    from g
    left join public.members m on m.member_no = g.mno
   order by g.mno, g.cid;
end;
$fn$;

revoke execute on function public.admin_lesson_progress(text, text) from public, anon;
grant execute on function public.admin_lesson_progress(text, text) to authenticated;
