-- XP за игру-знакомство (решение владельца 2026-12-29: счётчик XP в первой игре виден — пусть начисляется по-настоящему).
-- Клиент присылает число, которое показал счётчик игры (src/shared/lib/intro/introXp.js); сервер ему не верит на слово:
--   • начисляет ОДИН раз на профиль (колонка intro_xp: null — ещё не начислял) — повторный вызов, второе устройство и повтор
--     после сбоя сети возвращают уже начисленное и ничего не прибавляют;
--   • не больше потолка 48 (8 слов × 2 прохода × 2 XP за слово и запас на «Допрос у Мии»), отрицательное — ноль;
--   • только тому, у кого игра-знакомство отмечена сыгранной (intro_played_at, её ставит set_intro_result).
-- В дневные потолки XP (повторение, «Ещё игра») это начисление не входит и серию не двигает: оно разовое.
-- Идемпотентна: add column if not exists, create or replace. Вставлять в SQL Editor одним куском (функцию резать нельзя).

alter table public.user_profiles add column if not exists intro_xp integer;

create or replace function public.claim_intro_xp(p_xp integer) returns jsonb
    language plpgsql security definer
    set search_path = public
    as $$
declare
  v_uid uuid := auth.uid();
  v_cap constant integer := 48;
  prof  public.user_profiles;
  v_xp  integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  -- блокировка строки: два одновременных вызова (два устройства) идут по очереди, второй увидит intro_xp
  select * into prof from public.user_profiles where id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_profile');
  end if;
  if prof.intro_xp is not null then
    return jsonb_build_object('ok', true, 'xp', prof.intro_xp, 'repeat', true);
  end if;
  if prof.intro_played_at is null then
    return jsonb_build_object('ok', false, 'reason', 'not_played');
  end if;
  v_xp := least(greatest(coalesce(p_xp, 0), 0), v_cap);
  update public.user_profiles
    set xp = coalesce(xp, 0) + v_xp, intro_xp = v_xp
    where id = v_uid;
  return jsonb_build_object('ok', true, 'xp', v_xp, 'repeat', false);
end;
$$;

revoke all on function public.claim_intro_xp(integer) from public, anon;
grant execute on function public.claim_intro_xp(integer) to authenticated;
