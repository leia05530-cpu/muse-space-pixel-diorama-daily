import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
type Home = ApiResponse<typeof api, "getHome">;
type Profile = Home["profile"];
type Weather = NonNullable<Home["weather"]>;
type DiaryEntry = Home["diary"][number];

const OUTFITS = ["#e63946", "#457b9d", "#57a773", "#f4a259", "#9b5de5", "#ef6f9c", "#2a9d8f", "#3a2e28"];
const WALLS = ["#f2d8b3", "#cfe3d8", "#d6e4f0", "#f6d5dd", "#e8ddf2", "#f9e7b2"];
const HATS = [
{ id: "none", label: "不戴"},
{ id: "cap", label: "鸭舌帽"},
{ id: "bow", label: "蝴蝶结"},
{ id: "crown", label: "小皇冠"},
{ id: "beanie", label: "毛线帽"},
];
const MOODS = ["开心", "平静", "期待", "疲惫", "难过", "生气", "感动"];

function todayStr(offsetDays = 0): string {
const d = new Date(Date.now() + offsetDays * 86400000);
return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmtDate(date: string): string {
const d = new Date(`${date}T00:00:00`);
if (Number.isNaN(d.getTime())) return date;
return d.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short"});
}

function fmtTime(iso: string | null | undefined): string {
if (!iso) return "";
const d = new Date(iso);
if (Number.isNaN(d.getTime())) return "";
return d.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"});
}

type WeatherKind = "sunny" | "cloudy" | "rain" | "snow" | "thunder" | "fog";
function weatherKind(desc: string): WeatherKind {
const s = desc.toLowerCase();
if (/thunder|storm/.test(s)) return "thunder";
if (/snow|sleet|blizzard/.test(s)) return "snow";
if (/rain|shower|drizzle/.test(s)) return "rain";
if (/fog|mist|haze/.test(s)) return "fog";
if (/cloud|overcast/.test(s)) return "cloudy";
return "sunny";
}
const KIND_LABEL: Record<WeatherKind, string> = {
sunny: "晴",
cloudy: "多云",
rain: "雨",
snow: "雪",
thunder: "雷阵雨",
fog: "雾",
};
function zhDesc(desc: string): string {
const map: [RegExp, string][] = [
[/light rain/i, "小雨"],
[/heavy rain/i, "大雨"],
[/rain|shower/i, "有雨"],
[/snow/i, "下雪"],
[/thunder/i, "雷阵雨"],
[/mostly cloudy|overcast/i, "阴天"],
[/partly cloudy/i, "多云间晴"],
[/cloud/i, "多云"],
[/sunny|clear/i, "晴空万里"],
[/fog|mist/i, "有雾"],
];
for (const [re, label] of map) if (re.test(desc)) return label;
return KIND_LABEL[weatherKind(desc)];
}

function streakOf(diary: DiaryEntry[]): number {
const days = new Set(diary.filter((d) =>!d.isExample).map((d) => d.date));
let streak = 0;
let offset = days.has(todayStr())? 0: -1;
while (days.has(todayStr(offset))) {
streak += 1;
offset -= 1;
}
return streak;
}

/* ---------- pixel character ---------- */
const SPRITE = [
"....HHHH....",
"..HHHHHHHH..",
".HHHHHHHHHH.",
".HHSSSSSSHH.",
".HSSSSSSSSH.",
".HSSESS ESSH".replace(" ", "S"),
"..SSSSSSSS..",
"...SSSSSS...",
"..OOOOOOOO..",
".SOOOOOOOOS.",
".SOOWWWWOOS.",
"..OOOOOOOO..",
"..PPPPPPPP..",
"..PPP..PPP..",
"..PP....PP..",
".BBB....BBB.",
];
function Character({ outfit, hat}: { outfit: string; hat: string}) {
const colors: Record<string, string> = {
H: "#4a3226",
S: "#f6c89f",
E: "#2b2118",
O: outfit,
W: "#fffaf0",
P: "#35507a",
B: "#3a2e28",
};
const px = 3;
return (
<g className="anim-bob">
{SPRITE.map((row, y) =>
row.split("").map((ch, x) =>
colors[ch]? (
<rect key={`${x}-${y}`} x={x * px} y={y * px} width={px} height={px} fill={colors[ch]} />
): null,
),
)}
{hat === "cap" && (
<g>
<rect x={6} y={-3} width={24} height={6} fill="#457b9d" />
<rect x={24} y={3} width={12} height={3} fill="#457b9d" />
</g>
)}
{hat === "bow" && (
<g fill="#ef6f9c">
<rect x={18} y={-6} width={9} height={9} />
<rect x={30} y={-6} width={9} height={9} />
<rect x={27} y={-3} width={6} height={6} fill="#e63946" />
</g>
)}
{hat === "crown" && (
<g fill="#f4c542">
<rect x={9} y={-6} width={18} height={6} />
<rect x={9} y={-12} width={4} height={6} />
<rect x={16} y={-12} width={4} height={6} />
<rect x={23} y={-12} width={4} height={6} />
</g>
)}
{hat === "beanie" && (
<g>
<rect x={3} y={-6} width={30} height={9} fill="#57a773" />
<rect x={15} y={-12} width={6} height={6} fill="#fffaf0" />
</g>
)}
</g>
);
}

/* ---------- pixel room ---------- */
type RoomObject = "window" | "computer" | "shelf" | "bed" | "lamp" | "plant" | "cat" | "char";
const OBJECT_X: Record<RoomObject, number> = {
window: 52,
shelf: 104,
cat: 92,
char: 142,
computer: 168,
plant: 196,
lamp: 216,
bed: 252,
};

function Room({
profile,
weather,
newsCount,
charX,
bubble,
onObject,
}: {
profile: Profile;
weather: Weather | null;
newsCount: number;
charX: number;
bubble: string;
onObject: (o: RoomObject) => void;
}) {
const hour = new Date().getHours();
const night = hour < 6 || hour >= 19;
const dusk =!night && hour >= 17;
const kind = weather? weatherKind(weather.description): "sunny";
const sky = night? "#1b2a4a": dusk? "#f2a65a": kind === "rain" || kind === "thunder"? "#8fa3b8": "#a8d8ea";
const now = new Date();
const minAngle = now.getMinutes() * 6;
const hourAngle = (now.getHours() % 12) * 30 + now.getMinutes() / 2;
const books = ["#e63946", "#f4c542", "#57a773", "#457b9d", "#9b5de5", "#ef6f9c", "#2a9d8f", "#f4a259"];
const hotspots: { id: RoomObject; label: string; style: React.CSSProperties}[] = [
{ id: "window", label: "窗户，看天气", style: { left: "3%", top: "8%", width: "27%", height: "44%"}},
{ id: "shelf", label: "书架，写日记", style: { left: "31%", top: "16%", width: "15%", height: "52%"}},
{ id: "computer", label: "电脑，看 AI 日报", style: { left: "49%", top: "32%", width: "19%", height: "38%"}},
{ id: "lamp", label: profile.lampOn? "台灯，点一下关灯": "台灯，点一下开灯", style: { left: "68%", top: "34%", width: "9%", height: "40%"}},
{ id: "bed", label: "床，休息一下", style: { left: "77%", top: "46%", width: "22%", height: "34%"}},
{ id: "plant", label: "盆栽，浇浇水", style: { left: "60%", top: "58%", width: "10%", height: "24%"}},
{ id: "cat", label: "猫，摸摸它", style: { left: "24%", top: "78%", width: "16%", height: "16%"}},
{ id: "char", label: `角色${profile.charName}，打个招呼`, style: { left: `${(charX / 320) * 100}%`, top: "58%", width: "13%", height: "30%"}},
];
return (
<div className="pixel-box relative overflow-hidden bg-[var(--surface)]">
<svg viewBox="0 0 320 210" className="block w-full" role="img" aria-label="像素小房间">
<defs>
<clipPath id="winclip">
<rect x="22" y="26" width="66" height="76" />
</clipPath>
</defs>
{/* wall & floor */}
<rect x="0" y="0" width="320" height="152" fill={profile.wall} />
<rect x="0" y="152" width="320" height="58" fill="#b07d4f" />
{[162, 176, 190, 204].map((y) => (
<rect key={y} x="0" y={y} width="320" height="2" fill="#96683d" />
))}
<rect x="0" y="148" width="320" height="5" fill="#8a5a33" />
{/* string lights */}
<path d="M0 10 Q 80 26 160 12 T 320 10" fill="none" stroke="#3a2e28" strokeWidth="1.5" />
{[24, 56, 88, 120, 152, 184, 216, 248, 280].map((x, i) => (
<rect
key={x}
x={x}
y={12 + Math.sin(i) * 4}
width="5"
height="5"
fill={["#f4c542", "#ef6f9c", "#57a773", "#457b9d"][i % 4]}
opacity={profile.lampOn || night? 1: 0.45}
/>
))}
{/* window */}
<rect x="18" y="22" width="74" height="84" fill="#3a2e28" />
<g clipPath="url(#winclip)">
<rect x="22" y="26" width="66" height="76" fill={sky} />
{night? (
<g>
<rect x="66" y="34" width="14" height="14" fill="#f6f1e3" />
<rect x="62" y="38" width="6" height="6" fill={sky} />
{[[30, 36], [44, 30], [56, 44], [34, 54], [76, 58]].map(([x, y], i) => (
<rect key={i} x={x} y={y} width="3" height="3" fill="#fff7d6" />
))}
</g>
): kind!== "rain" && kind!== "thunder"? (
<g>
<rect x="62" y="32" width="18" height="18" fill="#f4c542" />
<rect x="66" y="28" width="10" height="26" fill="#f4c542" opacity="0.7" />
</g>
): null}
{(kind === "cloudy" || kind === "rain" || kind === "thunder" || kind === "snow") && (
<g fill={night? "#5a6b8a": "#eef4f8"} style={{ animation: "cloud-drift 5s ease-in-out infinite alternate"}}>
<rect x="28" y="38" width="34" height="10" />
<rect x="36" y="32" width="18" height="8" />
<rect x="56" y="48" width="26" height="8" opacity="0.85" />
</g>
)}
{kind === "rain" || kind === "thunder"? (
<g stroke="#dbeafe" strokeWidth="2">
{[30, 40, 50, 60, 70, 80].map((x, i) => (
<line
key={x}
x1={x}
y1={52}
x2={x - 3}
y2={62}
style={{ animation: `rain-fall 0.9s linear ${i * 0.15}s infinite`}}
/>
))}
</g>
): null}
{kind === "snow" && (
<g fill="#ffffff">
{[30, 42, 54, 66, 78].map((x, i) => (
<rect
key={x}
x={x}
y={50}
width="4"
height="4"
style={{ animation: `snow-fall 2.4s linear ${i * 0.4}s infinite`}}
/>
))}
</g>
)}
{kind === "thunder" && <path d="M58 52 L50 68 L57 68 L50 84 L66 64 L58 64 L64 52 Z" fill="#f4c542" />}
<rect x="22" y="88" width="66" height="14" fill={night? "#24365e": "#7fb069"} />
<rect x="30" y="80" width="8" height="10" fill={night? "#2e4470": "#5d9153"} />
<rect x="70" y="78" width="10" height="12" fill={night? "#2e4470": "#5d9153"} />
</g>
<rect x="53" y="22" width="4" height="84" fill="#3a2e28" />
<rect x="18" y="62" width="74" height="4" fill="#3a2e28" />
<rect x="14" y="106" width="82" height="6" fill="#8a5a33" />
<rect x="16" y="22" width="8" height="52" fill="#e63946" opacity="0.85" />
<rect x="86" y="22" width="8" height="52" fill="#e63946" opacity="0.85" />
{/* poster */}
<rect x="256" y="24" width="44" height="34" fill="#fffaf0" stroke="#3a2e28" strokeWidth="3" />
<rect x="262" y="30" width="10" height="10" fill="#f4c542" />
<path d="M260 54 L274 40 L284 50 L290 44 L296 54 Z" fill="#457b9d" />
{/* clock */}
<circle cx="196" cy="38" r="15" fill="#fffaf0" stroke="#3a2e28" strokeWidth="3" />
<line x1="196" y1="38" x2={196 + 8 * Math.sin((hourAngle * Math.PI) / 180)} y2={38 - 8 * Math.cos((hourAngle * Math.PI) / 180)} stroke="#3a2e28" strokeWidth="3" />
<line x1="196" y1="38" x2={196 + 11 * Math.sin((minAngle * Math.PI) / 180)} y2={38 - 11 * Math.cos((minAngle * Math.PI) / 180)} stroke="#e63946" strokeWidth="2" />
{/* bookshelf */}
<rect x="104" y="40" width="46" height="110" fill="#8a5a33" />
{[46, 78, 110].map((shelfY, si) => (
<g key={shelfY}>
<rect x="108" y={shelfY} width="38" height="28" fill="#6f4525" />
{books.slice(si * 2, si * 2 + 5).map((c, i) => (
<rect key={i} x={110 + i * 7} y={shelfY + 4 + (i % 2) * 3} width="5" height={24 - (i % 2) * 3} fill={c} />
))}
</g>
))}
<rect x="104" y="146" width="46" height="5" fill="#6f4525" />
{/* desk + computer */}
<rect x="160" y="112" width="66" height="6" fill="#8a5a33" />
<rect x="164" y="118" width="6" height="34" fill="#6f4525" />
<rect x="216" y="118" width="6" height="34" fill="#6f4525" />
<rect x="172" y="76" width="42" height="32" fill="#3a2e28" />
<rect x="176" y="80" width="34" height="24" fill="#1d3557" />
<rect x="179" y="83" width="18" height="3" fill="#f4c542" />
<rect x="179" y="89" width="26" height="3" fill="#a8d8ea" />
<rect x="179" y="95" width="22" height="3" fill="#a8d8ea" opacity="0.7" />
<rect x="206" y="95" width="3" height="5" fill="#57a773" className="anim-blink" />
<rect x="188" y="108" width="10" height="4" fill="#3a2e28" />
<rect x="176" y="114" width="34" height="4" fill="#d8cfb8" />
{newsCount > 0 && (
<g>
<circle cx="216" cy="76" r="8" fill="#e63946" stroke="#fffaf0" strokeWidth="2" />
<text x="216" y="80" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#fffaf0">
{newsCount}
</text>
</g>
)}
{/* plant */}
<rect x="196" y="134" width="16" height="14" fill="#c1553b" />
<rect x="202" y="118" width="4" height="16" fill="#3e7c4f" />
<rect x="192" y="116" width="10" height="8" fill="#57a773" />
<rect x="206" y="112" width="10" height="8" fill="#57a773" />
<rect x="198" y="106" width="10" height="9" fill="#6fbf8a" />
{/* floor lamp */}
{profile.lampOn && <ellipse cx="234" cy="96" rx="30" ry="34" fill="#f4c542" opacity={night? 0.35: 0.18} />}
<rect x="232" y="96" width="4" height="54" fill="#3a2e28" />
<path d="M224 96 L228 76 L240 76 L244 96 Z" fill={profile.lampOn? "#f4c542": "#b8ab90"} stroke="#3a2e28" strokeWidth="2" />
<rect x="226" y="150" width="16" height="4" fill="#3a2e28" />
{/* bed */}
<rect x="248" y="104" width="10" height="48" fill="#8a5a33" />
<rect x="248" y="128" width="66" height="16" fill="#fffaf0" />
<rect x="252" y="120" width="20" height="12" fill="#ffffff" stroke="#d8cfb8" strokeWidth="2" />
<rect x="272" y="126" width="42" height="18" fill="#2a9d8f" />
<rect x="272" y="126" width="42" height="5" fill="#57a773" />
<rect x="248" y="144" width="66" height="6" fill="#6f4525" />
{/* rug */}
<ellipse cx="152" cy="192" rx="92" ry="15" fill="#e63946" opacity="0.75" />
<ellipse cx="152" cy="192" rx="70" ry="11" fill="#f4a259" opacity="0.8" />
<ellipse cx="152" cy="192" rx="46" ry="7" fill="#f6f1e3" opacity="0.85" />
{/* cat */}
<g>
<rect x="84" y="186" width="26" height="10" fill="#f4a259" />
<rect x="104" y="180" width="12" height="12" fill="#f4a259" />
<rect x="104" y="176" width="4" height="5" fill="#f4a259" />
<rect x="112" y="176" width="4" height="5" fill="#f4a259" />
<rect x="107" y="186" width="3" height="2" fill="#3a2e28" />
<rect x="76" y="182" width="10" height="4" fill="#e07f3e" />
<text x="118" y="178" fontSize="11" fill="#7a6a58" style={{ animation: "zzz 2.6s ease-in-out infinite"}}>
z
</text>
</g>
{/* character */}
<g
style={{
transform: `translate(${charX}px, 140px)`,
transition: "transform 700ms ease-in-out",
}}
>
<Character outfit={profile.outfit} hat={profile.hat} />
</g>
{night &&!profile.lampOn && <rect x="0" y="0" width="320" height="210" fill="#101a33" opacity="0.45" pointerEvents="none" />}
</svg>
{/* speech bubble */}
<div
className="pixel-box pointer-events-none absolute z-10 max-w-[68%] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] leading-snug text-[var(--text)]"
style={{
left: `${Math.min(58, Math.max(2, ((charX + 18) / 320) * 100 - 6))}%`,
top: "4%",
transition: "left 700ms ease-in-out",
}}
role="status"
>
<span className="font-bold text-[var(--red)]">{profile.charName}：</span>
{bubble}
</div>
{hotspots.map((h) => (
<button
key={h.id}
type="button"
aria-label={h.label}
onClick={() => onObject(h.id)}
className="absolute z-20 cursor-pointer rounded-sm bg-transparent focus:outline-3 focus:outline-dashed focus:outline-[var(--red)]"
style={{...h.style, minHeight: 36}}
/>
))}
</div>
);
}

/* ---------- app ---------- */
export function App() {
const queryClient = useQueryClient();
const home = useQuery({ queryKey: ["home"], queryFn: () => api.getHome({})});
const data = home.data;
const [charX, setCharX] = useState(OBJECT_X.char);
const [bubble, setBubble] = useState("欢迎回家！点一点房间里的东西试试。");
const [notice, setNotice] = useState("");
const [tab, setTab] = useState<"daily" | "diary" | "dress">("daily");
const autoRefreshed = useRef(false);

const invalidate = () => queryClient.invalidateQueries({ queryKey: ["home"]});
const onError = (e: unknown) => setNotice(e instanceof Error? e.message: "操作失败，请重试");

const refresh = useMutation({
mutationFn: () => api.refreshDaily({}),
onSuccess: (r) => {
if (r.skippedWeather) setNotice("日报已刷新。填上城市后，窗外就是你那边的天气啦。");
else setNotice("今日日报已刷新。");
},
onError: () => {},
onSettled: invalidate,
});
const poke = useMutation({ mutationFn: (object: string) => api.poke({ object}), onError: () => {}, onSettled: invalidate});
const updateRoom = useMutation({
mutationFn: (args: { outfit?: string; hat?: string; wall?: string; lampOn?: boolean}) => api.updateRoom(args),
onError,
onSettled: invalidate,
});

// Auto-refresh stale weather/news once per open.
useEffect(() => {
if (!data || autoRefreshed.current || refresh.isPending) return;
const weatherStale =
!data.weather || Date.now() - new Date(data.weather.fetchedAt).getTime() > 3 * 3600000;
const newsStale =
data.news.length === 0 ||
Date.now() - new Date(data.news[0]?.fetchedAt?? 0).getTime() > 6 * 3600000;
if (data.profile.onboarded && (weatherStale || newsStale)) {
autoRefreshed.current = true;
refresh.mutate();
}
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [data]);

const lines = useMemo(() => {
if (!data) return {} as Record<RoomObject, string>;
const w = data.weather;
const hour = new Date().getHours();
const greet = hour < 6? "夜深啦": hour < 11? "早上好": hour < 14? "中午好": hour < 19? "下午好": "晚上好";
const name = data.profile.nickname? `，${data.profile.nickname}`: "";
return {
window: w
? `${w.city}现在${zhDesc(w.description)}${w.temperature!= null? `，${Math.round(w.temperature)}°C`: ""}。${weatherKind(w.description) === "rain"? "出门记得带伞！": weatherKind(w.description) === "sunny"? "适合晒晒太阳。": "看看窗外，心情会变好。"}`
: "还没填城市呢，去「装扮与资料」填上，窗外就是你那边的天气。",
computer:
data.news.length > 0
? `电脑里有 ${data.news.length} 条 AI 新闻，点开日报看看今天的大事。`
: "电脑还没连上新闻，点「刷新日报」试试。",
shelf:
data.diary.length > 0
? `书架上已经有 ${data.diary.length} 篇日记啦，今天也写两句吧。`
: "书架还空着，写下第一篇日记放上去吧。",
bed: hour >= 22 || hour < 6? "好困……你也早点休息，明天见。": "床铺得整整齐齐，午睡十分钟也不错。",
lamp: data.profile.lampOn? "咔哒，灯关啦。房间安静下来了。": "咔哒，灯亮啦！暖洋洋的。",
plant: "浇好水啦，它又长高了一点点。",
cat: "喵……（它翻了个身，继续睡）",
char: `${greet}${name}！我是${data.profile.charName}，今天也陪你看日报、写日记。`,
} as Record<RoomObject, string>;
}, [data]);

if (home.isPending) {
return (
<div className="min-h-screen bg-[var(--bg)] px-4 py-16 text-center text-[var(--dim)]">
<SafeAreaTopScrim backgroundColor="var(--bg)" />
<p className="pixel-font text-lg">正在打开像素小房间…</p>
</div>
);
}
if (home.error ||!data) {
return (
<div className="min-h-screen bg-[var(--bg)] px-4 py-16 text-center">
<SafeAreaTopScrim backgroundColor="var(--bg)" />
<p className="text-[var(--text)]">房间没打开：{home.error instanceof Error? home.error.message: "未知错误"}</p>
<button type="button" className="pixel-btn mt-4 bg-[var(--accent)] px-4 py-2 text-[var(--on-accent)]" onClick={() => home.refetch()}>
再试一次
</button>
</div>
);
}

const { profile, diary, weather, news} = data;
const streak = streakOf(diary);
const hour = new Date().getHours();
const greet = hour < 6? "夜深了": hour < 11? "早上好": hour < 14? "中午好": hour < 19? "下午好": "晚上好";

const handleObject = (o: RoomObject) => {
setCharX(OBJECT_X[o]);
setBubble(lines[o]);
poke.mutate(o);
if (o === "lamp") updateRoom.mutate({ lampOn:!profile.lampOn});
if (o === "computer" || o === "window") setTab("daily");
if (o === "shelf") setTab("diary");
};

return (
<div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
<SafeAreaTopScrim backgroundColor="var(--bg)" />
<main className="mx-auto w-full max-w-5xl px-3 pb-10 sm:px-5">
<header className="flex flex-wrap items-end justify-between gap-2 pt-4 pb-3">
<div>
<p className="pixel-font text-sm text-[var(--dim)]">
{new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long"})}
</p>
<h1 className="pixel-font text-2xl font-bold">
{greet}
{profile.nickname? `，${profile.nickname}`: ""} · 今日日报
</h1>
</div>
<div className="flex gap-2 text-[13px]">
<span className="pixel-box bg-[var(--surface)] px-2 py-1">日记 {diary.filter((d) =>!d.isExample).length} 篇</span>
<span className="pixel-box bg-[var(--surface)] px-2 py-1">连写 {streak} 天</span>
<span className="pixel-box bg-[var(--surface)] px-2 py-1">互动 {profile.interactions} 次</span>
</div>
</header>

<Room profile={profile} weather={weather} newsCount={news.length} charX={charX} bubble={bubble} onObject={handleObject} />
<p className="mt-2 text-center text-[13px] text-[var(--dim)]">点窗户、电脑、书架、台灯、床、盆栽或小猫，{profile.charName}会走过去。</p>

<nav aria-label="板块" className="mt-4 grid grid-cols-3 gap-2">
{(
[
["daily", "今日日报"],
["diary", "我的日记"],
["dress", "装扮与资料"],
] as const
).map(([id, label]) => (
<button
key={id}
type="button"
aria-pressed={tab === id}
onClick={() => setTab(id)}
className={`pixel-btn px-3 py-2.5 ${tab === id? "bg-[var(--accent)] text-[var(--on-accent)]": "bg-[var(--surface)]"}`}
>
{label}
</button>
))}
</nav>

{notice && (
<p role="status" className="pixel-box mt-3 bg-[var(--surface)] px-3 py-2 text-sm">
{notice}
</p>
)}

{tab === "daily" && (
<DailySection
data={data}
refresh={refresh}
onGoDress={() => setTab("dress")}
/>
)}
{tab === "diary" && <DiarySection diary={diary} charName={profile.charName} setNotice={setNotice} invalidate={invalidate} />}
{tab === "dress" && (
<DressSection data={data} setNotice={setNotice} invalidate={invalidate} updateRoom={updateRoom} />
)}
</main>

{!profile.onboarded && <Onboarding setNotice={setNotice} invalidate={invalidate} />}
</div>
);
}

function StatusText() {
return {
refreshing: "正在刷新…",
updated: "更新于 {time}",
lastUpdated: "上次更新 {time}",
failed: "这次刷新没成功，下面是上次的数据。",
slow: "刷新有点慢，还在等…",
};
}

function DailySection({
data,
refresh,
onGoDress,
}: {
data: Home;
refresh: ReturnType<typeof useMutation<{ skippedWeather: boolean}, Error, void>>;
onGoDress: () => void;
}) {
const { weather, news, profile} = data;
return (
<section aria-label="今日日报" className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
<div className="pixel-box bg-[var(--surface)] p-4">
<div className="flex items-center justify-between gap-2">
<h2 className="pixel-font text-lg font-bold">天气预报</h2>
<button
type="button"
className="pixel-btn bg-[var(--yellow)] px-3 py-1.5 text-sm text-[#3a2e28]"
disabled={refresh.isPending}
onClick={() => refresh.mutate()}
>
{refresh.isPending? "刷新中…": "刷新日报"}
</button>
</div>
<RefreshStatusLine status={data.weatherStatus} mutation={refresh} locale="zh-CN" text={StatusText()} className="mt-1 text-[13px] text-[var(--dim)]" />
{!profile.city? (
<div className="mt-3">
<p className="text-sm leading-relaxed">还没填城市，窗外只能先放晴。填上你所在的城市，房间窗外和这里都会变成你那边的真实天气。</p>
<button type="button" className="pixel-btn mt-3 bg-[var(--accent)] px-4 py-2 text-[var(--on-accent)]" onClick={onGoDress}>
去填城市
</button>
</div>
):!weather? (
<p className="mt-3 text-sm text-[var(--dim)]">还没有{profile.city}的天气数据，点「刷新日报」拉一次。</p>
): (
<div className="mt-3">
<div className="flex items-end justify-between">
<div>
<p className="text-sm text-[var(--dim)]">
{weather.city} · {zhDesc(weather.description)}
</p>
<p className="pixel-font text-5xl font-bold">
{weather.temperature!= null? `${Math.round(weather.temperature)}°`: "--"}
</p>
</div>
<dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
<div>最高 {weather.high!= null? `${Math.round(weather.high)}°`: "--"}</div>
<div>最低 {weather.low!= null? `${Math.round(weather.low)}°`: "--"}</div>
<div>体感 {weather.feelsLike!= null? `${Math.round(weather.feelsLike)}°`: "--"}</div>
<div>湿度 {weather.humidity!= null? `${Math.round(weather.humidity)}%`: "--"}</div>
<div>降雨 {weather.precipChance!= null? `${Math.round(weather.precipChance)}%`: "--"}</div>
<div>风 {weather.wind?? "--"}</div>
</dl>
</div>
<div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
{weather.days.slice(0, 6).map((d, i) => (
<div key={i} className="border-2 border-[var(--border)] bg-[var(--surface-alt)] px-2 py-2 text-center">
<p className="text-[12px] text-[var(--dim)]">{d.date? fmtDate(d.date): "—"}</p>
<p className="pixel-font font-bold">
{d.low!= null? Math.round(d.low): "--"}° / {d.high!= null? Math.round(d.high): "--"}°
</p>
<p className="text-[12px] text-[var(--dim)]">雨 {d.precipChance!= null? `${Math.round(d.precipChance)}%`: "--"}</p>
</div>
))}
</div>
<p className="mt-3 text-[12px] text-[var(--dim)]">数据更新于 {fmtTime(weather.fetchedAt)}</p>
</div>
)}
</div>

<div className="pixel-box bg-[var(--surface)] p-4">
<h2 className="pixel-font text-lg font-bold">AI 新闻简报</h2>
<RefreshStatusLine status={data.newsStatus} mutation={refresh} locale="zh-CN" text={StatusText()} className="mt-1 text-[13px] text-[var(--dim)]" />
{news.length === 0? (
<p className="mt-3 text-sm text-[var(--dim)]">还没有新闻。点左边的「刷新日报」，电脑会去搜今天的 AI 大事。</p>
): (
<ol className="mt-2 divide-y-2 divide-dashed divide-[var(--surface-alt)]">
{news.map((n, i) => (
<li key={n.id} className="py-3">
<a href={n.url} target="_blank" rel="noreferrer" className="group block">
<span className="pixel-font mr-2 inline-block bg-[var(--red)] px-1.5 py-0.5 text-[12px] font-bold text-white">
{String(i + 1).padStart(2, "0")}
</span>
<span className="font-bold leading-snug group-hover:underline">{n.title}</span>
</a>
{n.snippet && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[var(--dim)]">{n.snippet}</p>}
<p className="mt-1 text-[12px] text-[var(--dim)]">
来源：{n.source || "网络"}{n.publishedAt? ` · ${n.publishedAt}`: ""} · 点标题看原文
</p>
</li>
))}
</ol>
)}
</div>
</section>
);
}

function DiarySection({
diary,
charName,
setNotice,
invalidate,
}: {
diary: DiaryEntry[];
charName: string;
setNotice: (s: string) => void;
invalidate: () => void;
}) {
const [date, setDate] = useState(todayStr());
const [mood, setMood] = useState("平静");
const [text, setText] = useState("");
const [error, setError] = useState("");
const [editing, setEditing] = useState<number | null>(null);
const [editText, setEditText] = useState("");
const [editMood, setEditMood] = useState("平静");
const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

const add = useMutation({
mutationFn: () => api.addDiary({ date, mood, text: text.trim()}),
onSuccess: () => {
setText("");
setError("");
setNotice(`日记收好啦，${charName}把它放上了书架。`);
},
onError: (e) => setError(e instanceof Error? e.message: "保存失败"),
onSettled: invalidate,
});
const update = useMutation({
mutationFn: (id: number) => api.updateDiary({ id, mood: editMood, text: editText.trim()}),
onSuccess: () => setEditing(null),
onError: (e) => setNotice(e instanceof Error? e.message: "修改失败"),
onSettled: invalidate,
});
const remove = useMutation({
mutationFn: (id: number) => api.deleteDiary({ id}),
onSuccess: () => setConfirmDelete(null),
onError: (e) => setNotice(e instanceof Error? e.message: "删除失败"),
onSettled: invalidate,
});

const submit = (e: FormEvent) => {
e.preventDefault();
if (!text.trim()) {
setError("先写点什么再收进书架吧。");
return;
}
add.mutate();
};

return (
<section aria-label="我的日记" className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
<form onSubmit={submit} className="pixel-box h-fit bg-[var(--surface)] p-4">
<h2 className="pixel-font text-lg font-bold">写今天的日记</h2>
<label className="mt-3 block text-sm font-bold" htmlFor="diary-date">
日期
</label>
<input
id="diary-date"
aria-label="日记日期"
type="date"
value={date}
onChange={(e) => setDate(e.target.value)}
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2"
/>
<p className="mt-3 text-sm font-bold">今天的心情</p>
<div className="mt-1.5 flex flex-wrap gap-1.5">
{MOODS.map((m) => (
<button
key={m}
type="button"
aria-pressed={mood === m}
onClick={() => setMood(m)}
className={`border-2 border-[var(--border)] px-3 py-1.5 text-sm font-bold ${mood === m? "bg-[var(--yellow)] text-[#3a2e28]": "bg-[var(--surface-alt)]"}`}
>
{m}
</button>
))}
</div>
<label className="mt-3 block text-sm font-bold" htmlFor="diary-text">
正文
</label>
<textarea
{...FIELDS.addDiary.text}
id="diary-text"
value={text}
onChange={(e) => setText(e.target.value)}
rows={5}
placeholder="今天发生了什么？一句话也算数。"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 leading-relaxed"
/>
{error && (
<p role="alert" className="mt-1 text-sm font-bold text-[var(--red)]">
{error}
</p>
)}
<button type="submit" disabled={add.isPending} className="pixel-btn mt-3 w-full bg-[var(--red)] px-4 py-2.5 text-white">
{add.isPending? "收进书架中…": "收进书架"}
</button>
</form>

<div className="pixel-box bg-[var(--surface)] p-4">
<h2 className="pixel-font text-lg font-bold">书架上的日记</h2>
{diary.length === 0? (
<p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
书架还空着。写下第一篇，或者去「装扮与资料」载入示例看看样子。
</p>
): (
<ul className="mt-2 divide-y-2 divide-dashed divide-[var(--surface-alt)]">
{diary.map((d) => (
<li key={d.id} className="py-3">
<div className="flex flex-wrap items-center gap-2 text-[13px]">
<span className="pixel-font font-bold">{fmtDate(d.date)}</span>
<span className="border-2 border-[var(--border)] bg-[var(--surface-alt)] px-1.5 py-0.5 font-bold">{d.mood}</span>
{d.isExample && <span className="font-bold text-[var(--dim)]">示例</span>}
<span className="ml-auto flex gap-1.5">
<button
type="button"
className="border-2 border-[var(--border)] bg-[var(--surface-alt)] px-2.5 py-1 font-bold"
onClick={() => {
setEditing(d.id);
setEditText(d.text);
setEditMood(d.mood);
}}
>
编辑
</button>
{confirmDelete === d.id? (
<button
type="button"
className="border-2 border-[var(--border)] bg-[var(--red)] px-2.5 py-1 font-bold text-white"
disabled={remove.isPending}
onClick={() => remove.mutate(d.id)}
>
确认删除
</button>
): (
<button
type="button"
className="border-2 border-[var(--border)] bg-[var(--surface-alt)] px-2.5 py-1 font-bold"
onClick={() => setConfirmDelete(d.id)}
>
删除
</button>
)}
</span>
</div>
{editing === d.id? (
<div className="mt-2">
<div className="flex flex-wrap gap-1.5">
{MOODS.map((m) => (
<button
key={m}
type="button"
aria-pressed={editMood === m}
onClick={() => setEditMood(m)}
className={`border-2 border-[var(--border)] px-2.5 py-1 text-sm font-bold ${editMood === m? "bg-[var(--yellow)] text-[#3a2e28]": "bg-[var(--surface-alt)]"}`}
>
{m}
</button>
))}
</div>
<label className="sr-only" htmlFor={`edit-${d.id}`}>
编辑日记正文
</label>
<textarea
{...FIELDS.updateDiary.text}
id={`edit-${d.id}`}
value={editText}
onChange={(e) => setEditText(e.target.value)}
rows={4}
className="mt-2 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 leading-relaxed"
/>
<div className="mt-2 flex gap-2">
<button
type="button"
className="pixel-btn bg-[var(--accent)] px-4 py-2 text-[var(--on-accent)]"
disabled={update.isPending ||!editText.trim()}
onClick={() => update.mutate(d.id)}
>
保存修改
</button>
<button type="button" className="pixel-btn bg-[var(--surface)] px-4 py-2" onClick={() => setEditing(null)}>
取消
</button>
</div>
</div>
): (
<p className="mt-1.5 leading-relaxed whitespace-pre-wrap">{d.text}</p>
)}
</li>
))}
</ul>
)}
</div>
</section>
);
}

function DressSection({
data,
setNotice,
invalidate,
updateRoom,
}: {
data: Home;
setNotice: (s: string) => void;
invalidate: () => void;
updateRoom: { mutate: (args: { outfit?: string; hat?: string; wall?: string; lampOn?: boolean }) => void };
}) {
const { profile} = data;
const [nickname, setNickname] = useState(profile.nickname);
const [city, setCity] = useState(profile.city);
const [charName, setCharName] = useState(profile.charName);
const [error, setError] = useState("");
const hasExamples = data.diary.some((d) => d.isExample);

const save = useMutation({
mutationFn: () =>
api.saveProfile({
nickname: nickname.trim(),
city: city.trim(),
charName: charName.trim() || "小像素",
outfit: profile.outfit,
hat: profile.hat,
wall: profile.wall,
loadExample: false,
}),
onSuccess: () => {
setError("");
setNotice("资料保存好啦。城市变了的话，点「刷新日报」更新窗外天气。");
},
onError: (e) => setError(e instanceof Error? e.message: "保存失败"),
onSettled: invalidate,
});
const examples = useMutation({
mutationFn: async (action: "load" | "clear") =>
action === "load"? await api.loadExamples({}): await api.clearExamples({}),
onSuccess: (_r, action) => setNotice(action === "load"? "示例日记载入书架啦。": "示例已清空，你自己的日记还在。"),
onError: (e) => setNotice(e instanceof Error? e.message: "操作失败"),
onSettled: invalidate,
});

return (
<section aria-label="装扮与资料" className="mt-5 grid gap-5 lg:grid-cols-2">
<div className="pixel-box bg-[var(--surface)] p-4">
<h2 className="pixel-font text-lg font-bold">给{profile.charName}换装</h2>
<p className="mt-3 text-sm font-bold">衣服颜色</p>
<div className="mt-1.5 flex flex-wrap gap-2">
{OUTFITS.map((c) => (
<button
key={c}
type="button"
aria-label={`衣服颜色 ${c}`}
aria-pressed={profile.outfit === c}
onClick={() => updateRoom.mutate({ outfit: c})}
className={`h-10 w-10 border-[3px] ${profile.outfit === c? "border-[var(--red)]": "border-[var(--border)]"}`}
style={{ backgroundColor: c, minHeight: 40}}
/>
))}
</div>
<p className="mt-4 text-sm font-bold">帽子</p>
<div className="mt-1.5 flex flex-wrap gap-1.5">
{HATS.map((h) => (
<button
key={h.id}
type="button"
aria-pressed={profile.hat === h.id}
onClick={() => updateRoom.mutate({ hat: h.id})}
className={`border-2 border-[var(--border)] px-3 py-1.5 text-sm font-bold ${profile.hat === h.id? "bg-[var(--yellow)] text-[#3a2e28]": "bg-[var(--surface-alt)]"}`}
>
{h.label}
</button>
))}
</div>
<p className="mt-4 text-sm font-bold">墙面颜色</p>
<div className="mt-1.5 flex flex-wrap gap-2">
{WALLS.map((c) => (
<button
key={c}
type="button"
aria-label={`墙面颜色 ${c}`}
aria-pressed={profile.wall === c}
onClick={() => updateRoom.mutate({ wall: c})}
className={`h-10 w-10 border-[3px] ${profile.wall === c? "border-[var(--red)]": "border-[var(--border)]"}`}
style={{ backgroundColor: c, minHeight: 40}}
/>
))}
</div>
<button
type="button"
className="pixel-btn mt-5 bg-[var(--surface-alt)] px-4 py-2"
onClick={() => updateRoom.mutate({ lampOn:!profile.lampOn})}
>
{profile.lampOn? "关掉台灯": "打开台灯"}
</button>
</div>

<div className="pixel-box bg-[var(--surface)] p-4">
<h2 className="pixel-font text-lg font-bold">我的资料</h2>
<form
onSubmit={(e) => {
e.preventDefault();
save.mutate();
}}
>
<label className="mt-3 block text-sm font-bold" htmlFor="profile-nickname">
你的昵称
</label>
<input
{...FIELDS.saveProfile.nickname}
id="profile-nickname"
value={nickname}
onChange={(e) => setNickname(e.target.value)}
placeholder="例如：小林"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2"
/>
<label className="mt-3 block text-sm font-bold" htmlFor="profile-city">
所在城市（决定窗外天气）
</label>
<input
{...FIELDS.saveProfile.city}
id="profile-city"
value={city}
onChange={(e) => setCity(e.target.value)}
placeholder="例如：上海"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2"
/>
<label className="mt-3 block text-sm font-bold" htmlFor="profile-charname">
角色名字
</label>
<input
{...FIELDS.saveProfile.charName}
id="profile-charname"
value={charName}
onChange={(e) => setCharName(e.target.value)}
placeholder="例如：小像素"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2"
/>
{error && (
<p role="alert" className="mt-2 text-sm font-bold text-[var(--red)]">
{error}
</p>
)}
<button type="submit" disabled={save.isPending} className="pixel-btn mt-4 bg-[var(--accent)] px-5 py-2.5 text-[var(--on-accent)]">
{save.isPending? "保存中…": "保存资料"}
</button>
</form>
<div className="mt-6 border-t-2 border-dashed border-[var(--surface-alt)] pt-4">
<h3 className="pixel-font font-bold">示例日记</h3>
<p className="mt-1 text-sm text-[var(--dim)]">示例都标着[示例]，看懂用法后一键清空，不影响你自己写的日记。</p>
<div className="mt-3 flex flex-wrap gap-2">
<button
type="button"
className="pixel-btn bg-[var(--surface-alt)] px-4 py-2"
disabled={examples.isPending || hasExamples}
onClick={() => examples.mutate("load")}
>
{hasExamples? "示例已在书架上": "载入示例日记"}
</button>
<button
type="button"
className="pixel-btn bg-[var(--surface)] px-4 py-2 text-[var(--red)]"
disabled={examples.isPending ||!hasExamples}
onClick={() => examples.mutate("clear")}
>
一键清空示例
</button>
</div>
</div>
</div>
</section>
);
}

function Onboarding({
setNotice,
invalidate,
}: {
setNotice: (s: string) => void;
invalidate: () => void;
}) {
const [nickname, setNickname] = useState("");
const [city, setCity] = useState("");
const [charName, setCharName] = useState("小像素");
const [error, setError] = useState("");
const save = useMutation({
mutationFn: (args: { loadExample: boolean; skip?: boolean }) =>
api.saveProfile({
nickname: args.skip ? "" : nickname.trim(),
city: args.skip ? "" : city.trim(),
charName: args.skip ? "小像素" : charName.trim() || "小像素",
outfit: "#e63946",
hat: "none",
wall: "#f2d8b3",
loadExample: args.loadExample,
}),
onSuccess: () => setNotice("小房间布置好啦，点点房间里的东西试试。"),
onError: (e) => setError(e instanceof Error? e.message: "保存失败"),
onSettled: invalidate,
});
return (
<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="欢迎来到像素箱庭日报">
<div className="pixel-box max-h-[92vh] w-full max-w-md overflow-y-auto bg-[var(--surface)] p-5 text-[var(--text)]">
<p className="pixel-font text-sm text-[var(--dim)]">欢迎来到</p>
<h2 className="pixel-font mt-1 text-2xl font-bold">像素箱庭日报</h2>
<p className="mt-2 leading-relaxed">
一间属于你的像素小房间：窗外是你城市的真实天气，电脑里是今天的 AI 新闻简报，书架上放你的日记。先花半分钟填你的信息，之后随时能在「装扮与资料」里改。
</p>
<label className="mt-4 block text-sm font-bold" htmlFor="onboard-nickname">
你的昵称
</label>
<input
{...FIELDS.saveProfile.nickname}
id="onboard-nickname"
value={nickname}
onChange={(e) => setNickname(e.target.value)}
placeholder="例如：小林"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2.5"
/>
<label className="mt-3 block text-sm font-bold" htmlFor="onboard-city">
所在城市（决定窗外天气）
</label>
<input
{...FIELDS.saveProfile.city}
id="onboard-city"
value={city}
onChange={(e) => setCity(e.target.value)}
placeholder="例如：上海"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2.5"
/>
<label className="mt-3 block text-sm font-bold" htmlFor="onboard-charname">
给房间里的角色起个名字
</label>
<input
{...FIELDS.saveProfile.charName}
id="onboard-charname"
value={charName}
onChange={(e) => setCharName(e.target.value)}
placeholder="例如：小像素"
className="mt-1 w-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2.5"
/>
{error && (
<p role="alert" className="mt-2 text-sm font-bold text-[var(--red)]">
{error}
</p>
)}
<div className="mt-5 flex flex-col gap-2">
<button type="button" disabled={save.isPending} onClick={() => save.mutate({ loadExample: false })} className="pixel-btn bg-[var(--red)] px-4 py-3 text-white">
保存并开始
</button>
<button type="button" disabled={save.isPending} onClick={() => save.mutate({ loadExample: true })} className="pixel-btn bg-[var(--surface-alt)] px-4 py-2.5">
载入示例日记看看
</button>
<button
type="button"
disabled={save.isPending}
onClick={() => save.mutate({ loadExample: false, skip: true })}
className="px-4 py-2 font-bold text-[var(--dim)] underline"
>
先逛逛，跳过
</button>
</div>
<p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
示例日记都标着[示例]，看懂用法后可在「装扮与资料」一键清空。你的数据只存在你自己的空间里。
</p>
</div>
</div>
);
}
