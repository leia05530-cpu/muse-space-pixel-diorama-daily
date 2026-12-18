DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  char_name TEXT NOT NULL DEFAULT '小像素',
  outfit TEXT NOT NULL DEFAULT '#e63946',
  hat TEXT NOT NULL DEFAULT 'none',
  wall TEXT NOT NULL DEFAULT '#f2d8b3',
  lamp_on INTEGER NOT NULL DEFAULT 1,
  interactions INTEGER NOT NULL DEFAULT 0,
  onboarded INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '平静',
  text TEXT NOT NULL,
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE weather_cache (
  id INTEGER PRIMARY KEY,
  city TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE news_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  snippet TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  rank INTEGER NOT NULL DEFAULT 0,
  fetched_at INTEGER NOT NULL
);
