-- События финала-диалога модуля (2026-12-03, PLAN_PIT_DIALOG.md → разбор системы финалов, v3.3.428).
-- Без имён в белом списке log_events тихо отбросит события. Идемпотентна: повторный запуск ничего не меняет.
insert into public.app_event_names (name, note)
values
  ('pit_dialog_start', 'финал-диалог: сцена открылась (dialog)'),
  ('pit_dialog_turn', 'финал-диалог: ход ученика (dialog, turn, kind, intent, heard — только у непонятого ответа, до 60 знаков)'),
  ('pit_dialog_done', 'финал-диалог: сцена пройдена (dialog, lights, target_help, transfer_help, soft, forced)')
on conflict (name) do nothing;
