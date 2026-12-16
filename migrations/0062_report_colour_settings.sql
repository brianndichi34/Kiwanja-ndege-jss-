-- School-wide semantic colours used by Analysis and report-card previews.
alter table school_profile add column if not exists report_marks_color text not null default '#1d4ed8';
alter table school_profile add column if not exists report_total_marks_color text not null default '#0e7490';
alter table school_profile add column if not exists report_points_color text not null default '#7e22ce';
alter table school_profile add column if not exists report_levels_color text not null default '#b45309';
alter table school_profile add column if not exists report_position_color text not null default '#0e2a4a';
alter table school_profile add column if not exists report_level_colors jsonb not null default '{}'::jsonb;
