import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Singleton profile + room customization (id = 1).
export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  city: text("city").notNull().default(""),
  charName: text("char_name").notNull().default("小像素"),
  outfit: text("outfit").notNull().default("#e63946"),
  hat: text("hat").notNull().default("none"),
  wall: text("wall").notNull().default("#f2d8b3"),
  lampOn: integer("lamp_on").notNull().default(1),
  interactions: integer("interactions").notNull().default(0),
  onboarded: integer("onboarded").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const diary = sqliteTable("diary", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD, user's local day
  mood: text("mood").notNull().default("平静"),
  text: text("text").notNull(),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Latest weather snapshot (id = 1); payload is JSON of structured fields.
export const weatherCache = sqliteTable("weather_cache", {
  id: integer("id").primaryKey(),
  city: text("city").notNull(),
  payload: text("payload").notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
});

// Latest AI-news snapshot; replaced wholesale on each successful refresh.
export const newsItems = sqliteTable("news_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  source: text("source").notNull().default(""),
  url: text("url").notNull(),
  snippet: text("snippet").notNull().default(""),
  publishedAt: text("published_at"),
  rank: integer("rank").notNull().default(0),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
});
