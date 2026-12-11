-- Downloaded report-card rubber-stamp area settings
alter table school_profile add column if not exists show_stamp boolean not null default true;
alter table school_profile add column if not exists stamp_position text not null default 'lower_middle';
alter table school_profile drop constraint if exists school_profile_stamp_position_check;
alter table school_profile add constraint school_profile_stamp_position_check check (stamp_position in ('lower_left', 'lower_middle', 'top_center'));
