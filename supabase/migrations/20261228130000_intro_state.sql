-- «Знакомство» — первая, универсальная игра «Встряхни память» для нового пользователя (решения владельца 2026-12-28).
-- Состояние хранится на устройстве (гость) и в профиле (вошедший): клиент — src/shared/api/introApi.js, модель — src/shared/lib/intro/introState.js.
--   intro_offered_at — когда приглашение показали последний раз
--   intro_skipped_at — когда последний раз сказали «не сейчас»
--   intro_declines   — сколько раз отказались (повтор: на следующий день, потом ещё через день, дальше только вручную)
--   intro_played_at  — игра сыграна до конца (ждёт рассказа Пита во вкладке «Моя память»)
--   intro_done_at    — знакомство пройдено
--   intro_result     — итог игры (уровень-сигнал, метрики, слова-ошибки) — jsonb
-- Читает клиент свою строку сам (политика profiles_select_own), пишет только через RPC set_intro_result:
-- сервер СВОДИТ присланное с тем, что есть, — «пройдено» и «сыграно» не откатываются, счётчик и даты только растут
-- (так же сводит клиент: introState.mergeIntro). Поэтому вызов можно повторять, а два устройства не затирают друг друга.
-- Ещё: ключ app_settings.intro_ladder (лесенка слов первой игры, задаёт админ) читают все игроки, включая гостей.
-- Идемпотентна: add column if not exists, create or replace, on conflict do nothing.

alter table public.user_profiles add column if not exists intro_offered_at timestamptz;
alter table public.user_profiles add column if not exists intro_skipped_at timestamptz;
alter table public.user_profiles add column if not exists intro_declines   integer not null default 0;
alter table public.user_profiles add column if not exists intro_played_at  timestamptz;
alter table public.user_profiles add column if not exists intro_done_at    timestamptz;
alter table public.user_profiles add column if not exists intro_result     jsonb;

create or replace function public.set_intro_result(p_state jsonb) returns jsonb
    language plpgsql security definer
    set search_path = public
    as $$
declare
  v_uid      uuid := auth.uid();
  v_declines integer;
  v_offered  timestamptz;
  v_skipped  timestamptz;
  v_played   timestamptz;
  v_done     timestamptz;
  v_result   jsonb;
  r          public.user_profiles;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' then
    return jsonb_build_object('ok', false, 'reason', 'state');
  end if;
  begin
    v_declines := least(greatest(coalesce((p_state->>'declines')::integer, 0), 0), 99);
    -- время с устройства не может быть из будущего
    v_offered := least((p_state->>'offered_at')::timestamptz, now());
    v_skipped := least((p_state->>'skipped_at')::timestamptz, now());
    v_played  := least((p_state->>'played_at')::timestamptz,  now());
    v_done    := least((p_state->>'done_at')::timestamptz,    now());
  exception when others then
    return jsonb_build_object('ok', false, 'reason', 'state');
  end;
  v_result := p_state->'result';
  if v_result is null or jsonb_typeof(v_result) <> 'object' or length(v_result::text) > 20000 then
    v_result := null;
  end if;

  update public.user_profiles p set
    intro_declines   = greatest(p.intro_declines, v_declines),
    intro_offered_at = greatest(p.intro_offered_at, v_offered),   -- greatest пропускает null
    intro_skipped_at = greatest(p.intro_skipped_at, v_skipped),
    intro_played_at  = coalesce(p.intro_played_at, v_played, v_done),
    intro_done_at    = coalesce(p.intro_done_at, v_done),
    -- пройдено раньше — итог в профиле главнее присланного; иначе свежий итог заменяет прежний
    intro_result     = case when p.intro_done_at is not null then coalesce(p.intro_result, v_result)
                            else coalesce(v_result, p.intro_result) end
  where p.id = v_uid
  returning * into r;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_profile');
  end if;
  return jsonb_build_object(
    'ok', true,
    'intro_declines', r.intro_declines,
    'intro_offered_at', r.intro_offered_at,
    'intro_skipped_at', r.intro_skipped_at,
    'intro_played_at', r.intro_played_at,
    'intro_done_at', r.intro_done_at,
    'intro_result', r.intro_result);
end;
$$;

revoke all on function public.set_intro_result(jsonb) from public, anon;
grant execute on function public.set_intro_result(jsonb) to authenticated;

-- Лесенку слов первой игры читает клиент каждого игрока (и гостя) перед приглашением
insert into public.app_settings_public_keys (key, note) values
  ('intro_ladder', 'лесенка слов первой игры «Встряхни память» (знакомство): список слов опубликованных модулей с уровнем A1–B2, задаёт админ')
on conflict (key) do nothing;

-- События журнала (props: step / mode / words)
insert into public.app_event_names (name, note) values
  ('intro_game', 'знакомство — первая игра «Встряхни память»: offered / declined / started / aborted / played / done')
on conflict (name) do nothing;
