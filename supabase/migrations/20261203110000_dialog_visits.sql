-- Повторные визиты в сцену финала модуля (2026-12-03, решение владельца; PLAN_PIT_DIALOG.md → «Повторные визиты»).
-- Визит 1 — сам финал модуля. Визит 2 — через два дня, та же сцена с НОВЫМ содержанием. Визит 3 — через неделю,
-- первый сценарий. Когда какой визит предлагать, считает клиент (src/features/dialog/revisit/dialogRevisit.js) по этой
-- таблице; сервер только записывает факт визита (один раз) и начисляет XP за повторные.
--   help   — глубина помощи на целевой фразе: 0 — сказал сам, 1 — начало, 2 — фраза с пропуском, 3 — образец, null — не прозвучала;
--   lights — сколько ходов брали помощь Пита.
-- Идемпотентна: повторный запуск файла ничего не ломает.

create table if not exists public.dialog_visits (
  user_id   uuid not null references auth.users(id) on delete cascade,
  module_id text not null references public.curricula(id) on delete cascade,
  visit     smallint not null check (visit between 1 and 3),
  help      smallint,
  lights    smallint not null default 0,
  done_at   timestamptz not null default now(),
  primary key (user_id, module_id, visit)
);

comment on table public.dialog_visits is
  'Визиты в сцену финала модуля: 1 — финал, 2 — через два дня с новым содержанием, 3 — через неделю. Пишет только dialog_visit_done.';

alter table public.dialog_visits enable row level security;

drop policy if exists dialog_visits_select_own on public.dialog_visits;
create policy dialog_visits_select_own on public.dialog_visits
  for select to authenticated using (user_id = auth.uid());

revoke all on table public.dialog_visits from anon, authenticated;
grant select on table public.dialog_visits to authenticated;
grant all on table public.dialog_visits to service_role;

-- ---------------------------------------------------------------------------
-- Записать визит. Повтор того же визита ничего не меняет. Визиты 2 и 3 — +5 XP (один раз каждый);
-- визит 1 XP не даёт: за финал начисляет complete_lesson.
create or replace function public.dialog_visit_done(
  p_module_id text,
  p_visit integer,
  p_help integer default null,
  p_lights integer default 0
) returns jsonb
    language plpgsql security definer
    set search_path = public
    as $$
declare
  v_uid uuid := auth.uid();
  v_xp  constant int := 5;
  v_new boolean := false;
  v_got int := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if p_visit is null or p_visit not between 1 and 3 then
    return jsonb_build_object('ok', false, 'reason', 'visit');
  end if;
  if not exists (select 1 from public.curricula c where c.id = p_module_id) then
    return jsonb_build_object('ok', false, 'reason', 'module');
  end if;
  if p_visit > 1 and not exists (
    select 1 from public.dialog_visits v where v.user_id = v_uid and v.module_id = p_module_id and v.visit = 1
  ) then
    return jsonb_build_object('ok', false, 'reason', 'no_first');
  end if;

  insert into public.dialog_visits (user_id, module_id, visit, help, lights)
  values (v_uid, p_module_id, p_visit,
          case when p_help between 0 and 3 then p_help end,
          greatest(0, least(coalesce(p_lights, 0), 20)))
  on conflict (user_id, module_id, visit) do nothing;
  get diagnostics v_got = row_count;
  v_new := v_got > 0;

  if v_new and p_visit > 1 then
    update public.user_profiles set xp = xp + v_xp where id = v_uid;
  end if;

  return jsonb_build_object('ok', true, 'new', v_new, 'xp', case when v_new and p_visit > 1 then v_xp else 0 end);
end;
$$;

revoke all on function public.dialog_visit_done(text, integer, integer, integer) from public, anon;
grant execute on function public.dialog_visit_done(text, integer, integer, integer) to authenticated;
