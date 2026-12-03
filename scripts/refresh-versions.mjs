import { readFile, writeFile } from "node:fs/promises";

const destination = new URL("../version-data.json", import.meta.url);
const base = "https://sg-public-api-static.hoyoverse.com/content_v2_user/app/";
const games = [
  { id: "genshin", app: "a1b1f9d3315447cc", channel: "397", news: "https://genshin.hoyoverse.com/en/news/detail/" },
  { id: "star-rail", app: "113fe6d3b4514cdd", channel: "250", news: "https://hsr.hoyoverse.com/en-us/news/" },
  { id: "zenless", app: "3e9196a4b9274bd7", channel: "296", news: "https://zenless.hoyoverse.com/en-us/news/" },
];
const timestamp = String.raw`(20\d{2})/(\d{2})/(\d{2})\s+(\d{2}):(\d{2})\s*\(UTC\s*\+\s*8\)`;
const starts = new RegExp(String.raw`(?:Update Start Time\s*\]?|Update Time\s*Begins at|update maintenance begins(?: on)?|begin update maintenance on)\s*${timestamp}`, "i");
const ends = new RegExp(String.raw`Version\s+(\d+\.\d+)\s+(?:will run from after the Version\s+\d+\.\d+\s+update until|will run for\s+\d+\s+days,\s+ending on|will end on|ends on)\s+${timestamp}`, "i");
const updateTitle = /\bVersion\s+(\d+\.\d+)\b.*\bUpdate(?: Details| Announcement| Maintenance Preview)?$/i;

async function official(game, action, query) {
  const params = new URLSearchParams({ sLangKey: "en-us", ...query });
  const response = await fetch(`${base}${game.app}/${action}?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (data.retcode !== 0 || !data.data) throw new Error("Official API returned no data");
  return data.data;
}

function readDate(parts) {
  if (!parts) return null;
  const [year, month, day, hour, minute] = parts;
  const value = `${year}-${month}-${day}T${hour}:${minute}:00+08:00`;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

async function refresh(game, now) {
  const news = await official(game, "getContentList", { iChanId: game.channel, iPage: 1, iPageSize: 30 });
  const headlines = news.list.filter(({ sTitle }) => updateTitle.test(sTitle)).slice(0, 6);
  if (!headlines.length) throw new Error("No recognized patch announcements");
  const entries = await Promise.all(headlines.map(async ({ iInfoId, sTitle }) => {
    const raw = await official(game, "getContent", { iInfoId });
    const text = raw.sContent.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").slice(0, 4500);
    const version = sTitle.match(updateTitle)[1];
    const end = text.match(ends);
    return {
      version, title: sTitle.replace(/\s+Update(?: Details| Announcement| Maintenance Preview)?$/i, ""),
      startsAt: readDate(text.match(starts)?.slice(1)),
      endsAt: end?.[1] === version ? readDate(end.slice(2)) : null,
      source: game.news + iInfoId,
    };
  }));
  const dated = entries.filter((entry) => entry.startsAt)
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  const current = dated.find((entry) => Date.parse(entry.startsAt) <= now);
  if (!current) throw new Error("No dated patch announcement");
  // Prefer the current update's explicit end date. A later patch's official
  // maintenance start can establish the cutoff when no end is stated.
  const explicit = entries.find((entry) => entry.version === current.version && entry.endsAt);
  const details = entries.find((entry) => entry.version === current.version && entry.title !== `Version ${current.version}`) ?? current;
  const next = dated.filter((entry) => entry.version !== current.version && Date.parse(entry.startsAt) > now).at(-1);
  const endsAt = explicit?.endsAt ?? next?.startsAt ?? null;
  const active = !endsAt || Date.parse(endsAt) > now;
  return {
    version: active ? current.version : null,
    title: active ? details.title : null,
    endsAt: active ? endsAt : null,
    kind: explicit ? "official-end" : next ? "maintenance" : null,
    source: explicit?.source ?? next?.source ?? current.source,
  };
}

const previous = await readFile(destination, "utf8").then(JSON.parse).catch(() => ({}));
const now = Date.now();
const results = await Promise.allSettled(games.map((game) => refresh(game, now)));
const data = { ...previous };
for (const [index, result] of results.entries()) {
  const { id } = games[index];
  if (result.status === "fulfilled") {
    data[id] = { ...result.value, checkedAt: new Date(now).toISOString() };
    console.log(id, data[id].version, data[id].endsAt ?? "no official cutoff found");
  } else {
    console.error(id, result.reason.message);
  }
}
if (results.every((result) => result.status === "rejected")) process.exitCode = 1;
else await writeFile(destination, JSON.stringify(data, null, 2) + "\n");
