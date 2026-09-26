create table if not exists bot_widgets (
  bot_id text primary key references bots (id) on delete cascade,
  welcome text not null default '',
  logo_url text not null default '',
  position text not null default 'right',
  theme text not null default 'light',
  icon text not null default 'chat',
  width integer not null default 380,
  height integer not null default 560
);
