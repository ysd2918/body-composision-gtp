-- MY COACH: 사용자별 일일 기록과 설정을 위한 최소 스키마
-- daily_logs.payload에는 신체·식사·운동·음주·하루 마감 스냅샷/주관적 회고가 JSONB로 저장됩니다.
-- user_settings.payload에는 프로필·일정·버전이 있는 판단 엔진 기준(engineRules)과 변경 이력(engineHistory)이 저장됩니다.
-- JSONB payload 확장 방식이므로 코칭 엔진 v2에서 별도 테이블 변경은 필요하지 않습니다.
-- Supabase SQL Editor에서 한 번 실행하세요.
-- 브라우저에는 service_role key를 절대 넣지 마세요.

create table if not exists public.daily_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists daily_logs_set_updated_at on public.daily_logs;
create trigger daily_logs_set_updated_at
before update on public.daily_logs
for each row execute function public.set_updated_at();

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
before update on public.user_settings
for each row execute function public.set_updated_at();

alter table public.daily_logs enable row level security;
alter table public.user_settings enable row level security;

-- 최소 권한 부여: 인증된 사용자만 자신의 행에 접근
revoke all on table public.daily_logs from anon;
revoke all on table public.user_settings from anon;
grant select, insert, update, delete on table public.daily_logs to authenticated;
grant select, insert, update, delete on table public.user_settings to authenticated;

drop policy if exists "Users can read own daily logs" on public.daily_logs;
create policy "Users can read own daily logs"
on public.daily_logs for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own daily logs" on public.daily_logs;
create policy "Users can insert own daily logs"
on public.daily_logs for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own daily logs" on public.daily_logs;
create policy "Users can update own daily logs"
on public.daily_logs for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own daily logs" on public.daily_logs;
create policy "Users can delete own daily logs"
on public.daily_logs for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can read own settings" on public.user_settings;
create policy "Users can read own settings"
on public.user_settings for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own settings" on public.user_settings;
create policy "Users can insert own settings"
on public.user_settings for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own settings" on public.user_settings;
create policy "Users can update own settings"
on public.user_settings for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own settings" on public.user_settings;
create policy "Users can delete own settings"
on public.user_settings for delete to authenticated
using ((select auth.uid()) = user_id);
