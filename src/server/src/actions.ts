import {
defineAction,
refreshData,
refreshStatus,
refreshStatusSchema,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const WEATHER_KEY = "weather";
const NEWS_KEY = "ai-news";

const profileSchema = z.object({
nickname: z.string(),
city: z.string(),
charName: z.string(),
outfit: z.string(),
hat: z.string(),
wall: z.string(),
lampOn: z.boolean(),
interactions: z.number(),
onboarded: z.boolean(),
});

const weatherSchema = z.object({
city: z.string(),
location: z.string(),
description: z.string(),
temperature: z.number().nullable(),
feelsLike: z.number().nullable(),
high: z.number().nullable(),
low: z.number().nullable(),
humidity: z.number().nullable(),
precipChance: z.number().nullable(),
wind: z.string().nullable(),
uv: z.number().nullable(),
aqi: z.number().nullable(),
sunrise: z.string().nullable(),
sunset: z.string().nullable(),
days: z.array(
z.object({
date: z.string().nullable(),
summary: z.string().nullable(),
high: z.number().nullable(),
low: z.number().nullable(),
precipChance: z.number().nullable(),
}),
),
fetchedAt: z.string(),
});
type WeatherPayload = z.infer<typeof weatherSchema>;

const newsItemSchema = z.object({
id: z.number(),
title: z.string(),
source: z.string(),
url: z.string(),
snippet: z.string(),
publishedAt: z.string().nullable(),
fetchedAt: z.string(),
});

const diarySchema = z.object({
id: z.number(),
date: z.string(),
mood: z.string(),
text: z.string(),
isExample: z.boolean(),
createdAt: z.string(),
});

async function ensureProfile(ctx: Ctx) {
const db = ctx.db<typeof schema>();
const rows = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
if (rows[0]) return rows[0];
const [inserted] = await db
.insert(schema.profile)
.values({ id: 1})
.returning();
if (!inserted) throw new Error("初始化资料失败");
return inserted;
}

function toProfile(row: typeof schema.profile.$inferSelect) {
return {
nickname: row.nickname,
city: row.city,
charName: row.charName,
outfit: row.outfit,
hat: row.hat,
wall: row.wall,
lampOn: row.lampOn === 1,
interactions: row.interactions,
onboarded: row.onboarded === 1,
};
}

const EXAMPLE_DIARY: { mood: string; text: string; daysAgo: number}[] = [
{ mood: "开心", text: "[示例] 今天把像素小房间收拾好了，窗外的云飘得很慢。", daysAgo: 2},
{ mood: "平静", text: "[示例] 早上看了 AI 日报，有一条新模型发布，记下来慢慢研究。", daysAgo: 1},
{ mood: "期待", text: "[示例] 明天想试试给角色换一顶帽子，再写一篇长日记。", daysAgo: 0},
];

async function loadExamples(ctx: Ctx) {
const db = ctx.db<typeof schema>();
const existing = await db
.select()
.from(schema.diary)
.where(eq(schema.diary.isExample, 1));
if (existing.length > 0) return;
const now = new Date();
await db.insert(schema.diary).values(
EXAMPLE_DIARY.map((e) => {
const d = new Date(now.getTime() - e.daysAgo * 86400000);
const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
return { date, mood: e.mood, text: e.text, isExample: 1};
}),
);
}

async function fetchWeather(ctx: Ctx, city: string): Promise<WeatherPayload> {
const res = await ctx.tool.weather(`${city}天气`, { language_code: "zh"});
const c = res.content;
return {
city,
location: c.location,
description: c.conditions.description,
temperature: c.conditions.temperature,
feelsLike: c.conditions.feels_like?? null,
high: c.conditions.high?? null,
low: c.conditions.low?? null,
humidity: c.conditions.humidity_percent?? null,
precipChance: c.conditions.precipitation_chance?? null,
wind: c.conditions.wind?? null,
uv: c.conditions.uv_index?? null,
aqi: c.conditions.air_quality_index?? null,
sunrise: c.conditions.sunrise?? null,
sunset: c.conditions.sunset?? null,
days: c.forecast_days.slice(0, 6).map((d) => ({
date: d.date,
summary: d.summary,
high: d.high,
low: d.low,
precipChance: d.precipitation_chance?? null,
})),
fetchedAt: new Date().toISOString(),
};
}

type NewsRow = {
title: string;
source: string;
url: string;
snippet: string;
publishedAt: string | null;
rank: number;
};

async function fetchNews(ctx: Ctx): Promise<NewsRow[]> {
const queries: { q: string; lang: string}[] = [
{ q: "AI 大模型 发布 最新消息 今天", lang: "zh"},
{ q: "人工智能 行业新闻 今日动态", lang: "zh"},
{ q: "latest AI model release news today", lang: "en"},
];
const results = await Promise.all(
queries.map((item) =>
ctx.tool
.web_search(item.q, { language_code: item.lang})
.then((r) => r.content.results)
.catch(() => []),
),
);
const seen = new Set<string>();
const rows: NewsRow[] = [];
for (const list of results) {
for (const r of list) {
if (!r.url || seen.has(r.url)) continue;
seen.add(r.url);
const snippet = (r.snippet?? "").replace(/\s+/g, " ").trim().slice(0, 180);
rows.push({
title: r.title,
source: r.source?? "",
url: r.url,
snippet,
publishedAt: r.published_at?? null,
rank: rows.length,
});
if (rows.length >= 8) return rows;
}
}
if (rows.length === 0) throw new Error("这次没有搜到 AI 新闻，稍后再试");
return rows;
}

async function refreshWeather(ctx: Ctx, city: string) {
const db = ctx.db<typeof schema>();
return refreshData(ctx, WEATHER_KEY, {
label: "天气",
fetch: () => fetchWeather(ctx, city),
save: async (payload) => {
await db
.insert(schema.weatherCache)
.values({
id: 1,
city: payload.city,
payload: JSON.stringify(payload),
fetchedAt: new Date(payload.fetchedAt),
})
.onConflictDoUpdate({
target: schema.weatherCache.id,
set: {
city: payload.city,
payload: JSON.stringify(payload),
fetchedAt: new Date(payload.fetchedAt),
},
});
},
});
}

async function refreshNews(ctx: Ctx) {
const db = ctx.db<typeof schema>();
return refreshData(ctx, NEWS_KEY, {
label: "AI 新闻",
fetch: () => fetchNews(ctx),
save: async (rows) => {
const now = new Date();
await db.batch([
db.delete(schema.newsItems),
db.insert(schema.newsItems).values(
rows.map((r) => ({...r, fetchedAt: now})),
),
]);
},
});
}

export const Actions = {
getHome: defineAction({
description: "读取像素箱庭的全部数据：资料与房间装扮、日记、天气缓存、AI 新闻缓存及刷新状态。",
request: z.object({}),
response: z.object({
profile: profileSchema,
diary: z.array(diarySchema),
weather: weatherSchema.nullable(),
news: z.array(newsItemSchema),
weatherStatus: refreshStatusSchema,
newsStatus: refreshStatusSchema,
}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
const profile = await ensureProfile(ctx);
const diaryRows = await db
.select()
.from(schema.diary)
.orderBy(desc(schema.diary.date), desc(schema.diary.id))
.limit(90);
const weatherRows = await db
.select()
.from(schema.weatherCache)
.where(eq(schema.weatherCache.id, 1));
let weather: WeatherPayload | null = null;
const cached = weatherRows[0];
if (cached) {
const parsed = weatherSchema.safeParse(JSON.parse(cached.payload));
if (parsed.success) weather = parsed.data;
}
const newsRows = await db
.select()
.from(schema.newsItems)
.orderBy(asc(schema.newsItems.rank));
return {
profile: toProfile(profile),
diary: diaryRows.map((d) => ({
id: d.id,
date: d.date,
mood: d.mood,
text: d.text,
isExample: d.isExample === 1,
createdAt: d.createdAt.toISOString(),
})),
weather,
news: newsRows.map((n) => ({
id: n.id,
title: n.title,
source: n.source,
url: n.url,
snippet: n.snippet,
publishedAt: n.publishedAt,
fetchedAt: n.fetchedAt.toISOString(),
})),
weatherStatus: await refreshStatus(ctx, WEATHER_KEY),
newsStatus: await refreshStatus(ctx, NEWS_KEY),
};
},
}),

saveProfile: defineAction({
description: "保存昵称、城市、角色名与房间装扮；首次保存即完成引导，可选择载入示例日记。",
request: z.object({
nickname: z.string().trim().max(30).default(""),
city: z.string().trim().max(40).default(""),
charName: z.string().trim().min(1, "给角色起个名字").max(20).default("小像素"),
outfit: z.string().max(20).default("#e63946"),
hat: z.string().max(20).default("none"),
wall: z.string().max(20).default("#f2d8b3"),
loadExample: z.boolean().default(false),
}),
response: z.object({ profile: profileSchema}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
await ensureProfile(ctx);
const [updated] = await db
.update(schema.profile)
.set({
nickname: args.nickname,
city: args.city,
charName: args.charName,
outfit: args.outfit,
hat: args.hat,
wall: args.wall,
onboarded: 1,
updatedAt: new Date(),
})
.where(eq(schema.profile.id, 1))
.returning();
if (args.loadExample) await loadExamples(ctx);
ctx.invalidateQueries();
if (!updated) throw new Error("保存失败，请重试");
return { profile: toProfile(updated)};
},
}),

updateRoom: defineAction({
description: "更新房间装扮：服装颜色、帽子、墙面颜色或台灯开关。",
request: z.object({
outfit: z.string().max(20).optional(),
hat: z.string().max(20).optional(),
wall: z.string().max(20).optional(),
lampOn: z.boolean().optional(),
}),
response: z.object({ profile: profileSchema}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
await ensureProfile(ctx);
const set: Partial<typeof schema.profile.$inferInsert> = { updatedAt: new Date()};
if (args.outfit!== undefined) set.outfit = args.outfit;
if (args.hat!== undefined) set.hat = args.hat;
if (args.wall!== undefined) set.wall = args.wall;
if (args.lampOn!== undefined) set.lampOn = args.lampOn? 1: 0;
const [updated] = await db
.update(schema.profile)
.set(set)
.where(eq(schema.profile.id, 1))
.returning();
ctx.invalidateQueries();
if (!updated) throw new Error("保存失败，请重试");
return { profile: toProfile(updated)};
},
}),

poke: defineAction({
description: "记录一次与房间物件的互动，返回累计互动次数。",
request: z.object({ object: z.string().max(30)}),
response: z.object({ interactions: z.number()}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
const profile = await ensureProfile(ctx);
const next = profile.interactions + 1;
await db
.update(schema.profile)
.set({ interactions: next, updatedAt: new Date()})
.where(eq(schema.profile.id, 1));
ctx.invalidateQueries();
return { interactions: next};
},
}),

addDiary: defineAction({
description: "写一篇日记（日期、心情、正文）。",
request: z.object({
date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式不对"),
mood: z.string().trim().min(1).max(10).default("平静"),
text: z.string().trim().min(1, "先写点什么").max(2000),
}),
response: z.object({ id: z.number()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
const [inserted] = await db
.insert(schema.diary)
.values({ date: args.date, mood: args.mood, text: args.text, isExample: 0})
.returning();
if (!inserted) throw new Error("保存失败，请重试");
ctx.invalidateQueries();
return { id: inserted.id};
},
}),

updateDiary: defineAction({
description: "修改一篇日记的心情与正文。",
request: z.object({
id: z.number().int().positive(),
mood: z.string().trim().min(1).max(10),
text: z.string().trim().min(1, "正文不能为空").max(2000),
}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
await db
.update(schema.diary)
.set({ mood: args.mood, text: args.text, isExample: 0})
.where(eq(schema.diary.id, args.id));
ctx.invalidateQueries();
return { ok: true};
},
}),

deleteDiary: defineAction({
description: "删除一篇日记。",
request: z.object({ id: z.number().int().positive()}),
response: z.object({ ok: z.boolean()}),
async handler(ctx, args) {
const db = ctx.db<typeof schema>();
await db.delete(schema.diary).where(eq(schema.diary.id, args.id));
ctx.invalidateQueries();
return { ok: true};
},
}),

loadExamples: defineAction({
description: "载入标有[示例]的示例日记（已有示例时不重复载入）。",
request: z.object({}),
response: z.object({ ok: z.boolean()}),
async handler(ctx) {
await loadExamples(ctx);
ctx.invalidateQueries();
return { ok: true};
},
}),

clearExamples: defineAction({
description: "一键清空全部示例日记，不影响自己写的内容。",
request: z.object({}),
response: z.object({ ok: z.boolean()}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
await db.delete(schema.diary).where(eq(schema.diary.isExample, 1));
ctx.invalidateQueries();
return { ok: true};
},
}),

refreshDaily: defineAction({
description: "刷新今日日报：按已存城市拉天气，并搜索最新 AI 新闻简报；失败时保留旧缓存。",
request: z.object({}),
response: z.object({
weatherStatus: refreshStatusSchema,
newsStatus: refreshStatusSchema,
skippedWeather: z.boolean(),
}),
async handler(ctx) {
const profile = await ensureProfile(ctx);
const city = profile.city.trim();
let weatherStatus = await refreshStatus(ctx, WEATHER_KEY);
if (city) {
weatherStatus = await refreshWeather(ctx, city).catch(() =>
refreshStatus(ctx, WEATHER_KEY),
);
}
const newsStatus = await refreshNews(ctx).catch(() =>
refreshStatus(ctx, NEWS_KEY),
);
ctx.invalidateQueries();
return { weatherStatus, newsStatus, skippedWeather:!city};
},
}),
} satisfies ActionsModule;
