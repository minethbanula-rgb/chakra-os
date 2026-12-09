-- Shelf time: when a project entered its stage, its full stage history and when it went on hold.
alter table public.projects
  add column if not exists stage_entered_at timestamptz,
  add column if not exists stage_log jsonb not null default '[]'::jsonb check (jsonb_typeof(stage_log) = 'array'),
  add column if not exists hold_since timestamptz;

-- Existing projects start their history at their last edit, the closest record of the last stage move.
update public.projects
set stage_entered_at = updated_at,
    stage_log = jsonb_build_array(jsonb_build_object('stage', stage, 'at', updated_at, 'by', null)),
    hold_since = case when on_hold then updated_at end
where stage_entered_at is null;

-- Customization (branding, terminology, stage labels, shelf limits, modules). Shape is validated in the app.
alter table public.workspaces
  add column if not exists prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object');
