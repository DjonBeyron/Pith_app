-- Этап игры «Встряхни память» → память слов, XP и серия одним запросом (2026-12-02,
-- PLAN_RACE_INTEGRATION_FABLE.md → этап 2; решения владельца — PROJECT.md, v3.3.416).
-- Клиент (src/shared/api/gameStageApi.js) после КАЖДОГО этапа игры шлёт слова этапа:
--   memory_game_stage('<ключ игры>', 'words' | 'phrases' | 'boss' | 'final',
--                     [{ "word": "...", "outcome": "good|hard|again", "events": {...} }, ...])
-- Правила:
--   * шаг слова двигает та же memory_review_word (source 'game') — правило одно с карточками;
--   * повтор запроса с тем же ключом игры и этапом ничего не пишет (game_stage_log) и
--     возвращает прежний ответ: повторный финал и повтор после обрыва сети безопасны;
--   * XP: слово «пора повторить», названное верно (good / hard) — 2 XP, потолок общий с
--     карточками (20 в день, review_xp_today); слово НЕ «пора», названное верно — 1 XP,
--     свой потолок 10 в день (game_xp_today) — это «Ещё игра»;
--   * день серии — если в этапе было хоть одно слово «пора повторить» (как у карточек);
--   * в отпуске игра ничего не пишет (reason 'vacation').
-- Идемпотентна: повторный запуск файла ничего не ломает.

alter table public.user_profiles
  add column if not exists game_xp_date date;
alter table public.user_profiles
  add column if not exists game_xp_today integer not null default 0;

comment on column public.user_profiles.game_xp_today is
  'XP игры «Встряхни память» за слова НЕ «пора» («Ещё игра»), начисленный в день game_xp_date. Потолок 10 — в memory_game_stage.';

-- ---------------------------------------------------------------------------
-- Журнал записанных этапов: ключ игры + этап — один раз
create table if not exists public.game_stage_log (
  user_id    uuid not null references auth.users(id) on delete cascade,
  game_id    text not null,
  stage      text not null,
  result     jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id, stage)
);

comment on table public.game_stage_log is
  'Игра «Встряхни память»: какие этапы какой игры уже записаны в память (защита от повторной записи). Пишет только memory_game_stage.';

alter table public.game_stage_log enable row level security;

drop policy if exists game_stage_log_select_own on public.game_stage_log;
create policy game_stage_log_select_own on public.game_stage_log
  for select to authenticated using (user_id = auth.uid());

revoke all on table public.game_stage_log from anon, authenticated;
grant select on table public.game_stage_log to authenticated;
grant all on table public.game_stage_log to service_role;

-- ---------------------------------------------------------------------------
create or replace function public.memory_game_stage(
  p_game_id text,
  p_stage text,
  p_items jsonb
) returns jsonb
    language plpgsql security definer
    set search_path = public
    as $$
declare
  v_uid        uuid := auth.uid();
  v_day_cap    constant int := 20;  -- общий с карточками (memory_finish_session)
  v_day_per    constant int := 2;
  v_extra_cap  constant int := 10;  -- «Ещё игра»
  prof         public.user_profiles;
  v_today      date;
  v_old        jsonb;
  r            record;
  v_word       text;
  v_outcome    text;
  v_due        date;
  v_res        jsonb;
  v_day_before int;
  v_ex_before  int;
  v_xp_day     int := 0;
  v_xp_extra   int := 0;
  v_written    int := 0;
  v_skipped    int := 0;
  v_any_due    boolean := false;
  v_pay        boolean;
  v_items      jsonb := '[]'::jsonb;
  v_streak     jsonb := null;
  v_out        jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if p_game_id is null or length(p_game_id) < 8 or length(p_game_id) > 64 then
    return jsonb_build_object('ok', false, 'reason', 'game');
  end if;
  if p_stage is null or p_stage not in ('words', 'phrases', 'boss', 'final') then
    return jsonb_build_object('ok', false, 'reason', 'stage');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    return jsonb_build_object('ok', false, 'reason', 'items');
  end if;

  -- Блокировка профиля: два одновременных запроса одной игры идут по очереди
  select * into prof from public.user_profiles where id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'profile');
  end if;
  if prof.vacation_since is not null then
    return jsonb_build_object('ok', false, 'reason', 'vacation');
  end if;

  select result into v_old from public.game_stage_log
  where user_id = v_uid and game_id = p_game_id and stage = p_stage;
  if found then
    return coalesce(v_old, jsonb_build_object('ok', true)) || jsonb_build_object('repeat', true);
  end if;

  v_today      := public.user_local_today(v_uid);
  v_day_before := case when prof.review_xp_date = v_today then prof.review_xp_today else 0 end;
  v_ex_before  := case when prof.game_xp_date = v_today then prof.game_xp_today else 0 end;

  for r in select value as item from jsonb_array_elements(p_items) loop
    v_word    := public.word_key(r.item->>'word');
    v_outcome := r.item->>'outcome';
    if v_word is null or v_outcome is null or v_outcome not in ('good', 'hard', 'again') then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    select due_on into v_due from public.word_memory where user_id = v_uid and word = v_word;
    if not found then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_res := public.memory_review_word(v_word, v_outcome, null, null, 'game', r.item->'events');
    if not coalesce((v_res->>'ok')::boolean, false) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    v_written := v_written + 1;
    v_pay := false;

    if v_due <= v_today then
      v_any_due := true;
      if v_outcome in ('good', 'hard') and v_day_before + v_xp_day + v_day_per <= v_day_cap then
        v_xp_day := v_xp_day + v_day_per;
        v_pay := true;
      end if;
    elsif v_outcome in ('good', 'hard') and v_ex_before + v_xp_extra + 1 <= v_extra_cap then
      v_xp_extra := v_xp_extra + 1;
      v_pay := true;
    end if;

    if v_pay then
      update public.review_events set xp_awarded = true
      where id = (select e.id from public.review_events e
                  where e.user_id = v_uid and e.word = v_word and e.source = 'game'
                  order by e.id desc limit 1);
    end if;

    v_items := v_items || jsonb_build_object(
      'word', v_word, 'outcome', v_outcome, 'prev_step', v_res->'prev_step',
      'step', v_res->'step', 'applied', v_res->'applied', 'due', v_due <= v_today, 'paid', v_pay);
  end loop;

  if v_xp_day + v_xp_extra > 0 then
    update public.user_profiles
    set xp = xp + v_xp_day + v_xp_extra,
        review_xp_date  = case when v_xp_day > 0 then v_today else review_xp_date end,
        review_xp_today = case when v_xp_day > 0 then v_day_before + v_xp_day else review_xp_today end,
        game_xp_date    = case when v_xp_extra > 0 then v_today else game_xp_date end,
        game_xp_today   = case when v_xp_extra > 0 then v_ex_before + v_xp_extra else game_xp_today end
    where id = v_uid;
  end if;

  if v_any_due then
    v_streak := public.bump_streak_on_lesson();
  end if;

  v_out := jsonb_build_object(
    'ok', true, 'xp', v_xp_day + v_xp_extra, 'xp_day', v_xp_day, 'xp_extra', v_xp_extra,
    'xp_today', v_day_before + v_xp_day, 'xp_cap', v_day_cap,
    'extra_today', v_ex_before + v_xp_extra, 'extra_cap', v_extra_cap,
    'written', v_written, 'skipped', v_skipped, 'streak', v_streak, 'items', v_items);

  insert into public.game_stage_log (user_id, game_id, stage, result)
  values (v_uid, p_game_id, p_stage, v_out);

  return v_out;
end;
$$;

revoke all on function public.memory_game_stage(text, text, jsonb) from public, anon;
grant execute on function public.memory_game_stage(text, text, jsonb) to authenticated;
