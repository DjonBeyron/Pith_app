-- Посты ленты (решение владельца 2026-12-29): карусели-карточки с Питом между роликами ленты, конструктор — Админ → «Посты».
-- Пост = 1–5 слайдов по шаблонам (slides jsonb: «пары», «фото с подписью», «формула» — src/features/posts/postModel.js).
-- Статусы как у модулей: черновик (published = false) → превью (published = true, preview_only = true — в ленте видит только админ)
-- → опубликован (published = true, preview_only = false — видят все, включая гостей).
-- Миграция идемпотентна: её можно выполнять повторно. Функций plpgsql нет — файл можно вставлять в SQL Editor и по частям.

create table if not exists public.feed_posts (
  id               uuid primary key default gen_random_uuid(),
  title            text not null default '',
  slides           jsonb not null default '[]'::jsonb,
  show_translation text not null default 'always',   -- 'always' — перевод виден сразу, 'tap' — по нажатию на фразу
  game_enabled     boolean not null default true,     -- кнопка «Прогнать слова» под постом
  published        boolean not null default false,
  preview_only     boolean not null default false,
  sort             integer not null default 0,        -- порядок постов в ленте (меньше — раньше)
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

alter table public.feed_posts add column if not exists show_translation text not null default 'always';
alter table public.feed_posts add column if not exists game_enabled boolean not null default true;
alter table public.feed_posts add column if not exists preview_only boolean not null default false;
alter table public.feed_posts add column if not exists sort integer not null default 0;

alter table public.feed_posts drop constraint if exists feed_posts_show_translation_check;
alter table public.feed_posts add constraint feed_posts_show_translation_check check (show_translation in ('always', 'tap'));

create index if not exists feed_posts_feed_idx on public.feed_posts (sort, created_at) where published;

alter table public.feed_posts enable row level security;

-- Читают все (и гости): только опубликованные и не превью. Админ читает всё (черновики и превью).
drop policy if exists feed_posts_select_published on public.feed_posts;
create policy feed_posts_select_published on public.feed_posts for select
  using ((published and not preview_only) or public.is_admin());

-- Пишет только админ.
drop policy if exists feed_posts_write_admin on public.feed_posts;
create policy feed_posts_write_admin on public.feed_posts to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on table public.feed_posts to anon;
grant all on table public.feed_posts to authenticated;
grant all on table public.feed_posts to service_role;
