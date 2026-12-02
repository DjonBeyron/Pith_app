-- Повторные визиты в сцену финала: связь с памятью слов и напоминание-пуш (2026-12-03, PLAN_PIT_DIALOG.md → «Повторные визиты»).
-- 1) dialog_visit_done получает слова целевой фразы (p_words). Если в визите понадобилась глубокая помощь (p_help >= 2: фраза с
--    пропуском или образец), слова фразы, которые есть в памяти ученика, придут на повторение завтра (шаг не меняется — как промах
--    в «Скажи вслух»). Сказал сам или с лёгкой подсказкой — память не трогаем.
-- 2) push_audience_dialog_visit() — кому сегодня открылся визит (второй — через 2 дня после финала, если у диалога есть второе
--    содержание; третий — через 7 дней или через 2 дня после второго визита с глубокой помощью). Один пуш в день открытия визита,
--    в 18 часов по времени пользователя; не шлём, если сегодня уже ушёл другой пуш-напоминание. Правило сроков — то же, что на
--    клиенте (src/features/dialog/revisit/dialogRevisit.js).
-- Идемпотентна: повторный запуск файла ничего не ломает.

drop function if exists public.dialog_visit_done(text, integer, integer, integer);

create or replace function public.dialog_visit_done(
  p_module_id text,
  p_visit integer,
  p_help integer default null,
  p_lights integer default 0,
  p_words text[] default null
) returns jsonb
    language plpgsql security definer
    set search_path = public
    as $$
declare
  v_uid   uuid := auth.uid();
  v_xp    constant int := 5;
  v_new   boolean := false;
  v_got   int := 0;
  v_moved int := 0;
  v_keys  text[];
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

  -- Глубокая помощь: слова фразы — на повторение завтра (только те, что уже есть в памяти)
  if v_new and p_help >= 2 and p_words is not null and cardinality(p_words) between 1 and 20 then
    select array_agg(distinct k) into v_keys
    from (select public.word_key(w) as k from unnest(p_words) as w) t
    where k is not null;
    if v_keys is not null then
      update public.word_memory
      set due_on = least(due_on, public.user_local_today(v_uid) + 1)
      where user_id = v_uid and word = any(v_keys);
      get diagnostics v_moved = row_count;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'new', v_new, 'xp', case when v_new and p_visit > 1 then v_xp else 0 end, 'moved', v_moved);
end;
$$;

revoke all on function public.dialog_visit_done(text, integer, integer, integer, text[]) from public, anon;
grant execute on function public.dialog_visit_done(text, integer, integer, integer, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Кому сегодня открылся повторный визит: uid и название сцены (плейсхолдер {place} шаблона)
create or replace function public.push_audience_dialog_visit()
returns table(uid uuid, place text)
    language sql stable security definer
    set search_path = public
    as $$
  with v as (
    select d.user_id, d.module_id,
           max(d.done_at) filter (where d.visit = 1) as d1,
           max(d.done_at) filter (where d.visit = 2) as d2,
           max(d.help)    filter (where d.visit = 2) as h2,
           bool_or(d.visit = 3) as has3
    from public.dialog_visits d
    group by d.user_id, d.module_id
  ),
  c as (
    select v.*, p.tz,
           (now() at time zone p.tz)::date as today,
           extract(hour from now() at time zone p.tz)::int as hour_now,
           (v.d1 at time zone p.tz)::date as day1,
           (v.d2 at time zone p.tz)::date as day2,
           (select l.script->'pitDialog' from public.curricula cu
              join public.lessons l on l.id = cu.lesson_ids->>(jsonb_array_length(cu.lesson_ids) - 1)
            where cu.id = v.module_id and l.published) as dialog
    from v
    join public.user_profiles p on p.id = v.user_id
    where v.d1 is not null
      and p.tz is not null
      and p.vacation_since is null
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  ),
  due as (
    select c.user_id, coalesce(c.dialog->>'title', 'кафе') as place
    from c
    where c.hour_now = 18
      and c.dialog is not null
      and (
        (c.d2 is null and c.today = c.day1 + 2 and jsonb_typeof(c.dialog->'revisit'->'turns') = 'array')
        or (not c.has3 and c.today = case when c.d2 is not null and c.h2 >= 2 then least(c.day1 + 7, c.day2 + 2) else c.day1 + 7 end)
      )
      and not exists (
        select 1 from public.push_trigger_log l
        where l.user_id = c.user_id
          and l.trigger_kind in ('dialog_visit', 'review_due', 'inactive_today', 'streak_risk')
          and (l.sent_at at time zone c.tz)::date = c.today)
  )
  select distinct on (d.user_id) d.user_id, d.place from due d order by d.user_id, d.place;
$$;

revoke all on function public.push_audience_dialog_visit() from public, anon, authenticated;
grant execute on function public.push_audience_dialog_visit() to service_role;

-- Шаблон по умолчанию (правится в админке → «Пуши»). Тап — во вкладку «Моя память», там карточка визита
insert into public.push_templates (name, title, body, url, trigger_kind, enabled)
select 'Мия зовёт в кафе', 'Мия зовёт в кафе',
       'Загляни в «{place}» на пару минут: проверим, что фраза на месте', '/?tab=learn', 'dialog_visit', true
where not exists (select 1 from public.push_templates where trigger_kind = 'dialog_visit');
