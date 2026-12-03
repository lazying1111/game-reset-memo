const games = [
  { id: "genshin", name: "原神", names: ["原神", "Genshin Impact", "Genshin"] },
  { id: "star-rail", name: "崩壞：星穹鐵道", names: ["崩壞：星穹鐵道", "崩坏星穹铁道", "星穹鐵道", "星穹铁道", "星鐵", "星铁", "Honkai: Star Rail", "Star Rail", "HSR"] },
  { id: "zenless", name: "絕區零", names: ["絕區零", "绝区零", "Zenless Zone Zero", "ZZZ"] },
];
const normalized = (name) => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const gameForName = (name) => games.find((game) => game.names.some((alias) => normalized(alias) === normalized(name)));
const taipei = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "long", timeStyle: "short", hourCycle: "h23", timeZone: "Asia/Taipei",
});

let versionsRequest;
async function versionData() {
  if (!versionsRequest) {
    const get = async (url) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(5500) });
      if (!response.ok) throw new Error("Version data unavailable");
      return response.json();
    };
    versionsRequest = get("https://raw.githubusercontent.com/lazying1111/game-reset-memo/main/version-data.json")
      .catch(() => get("./version-data.json"))
      .catch((error) => {
        versionsRequest = undefined;
        throw error;
      });
  }
  return versionsRequest;
}

const list = document.getElementById("version-list");
const empty = document.getElementById("version-empty");
let generation = 0;
let clocks = [];

export function manualEndTimestamp(value) {
  if (!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value ?? "")) return NaN;
  const timestamp = Date.parse(value + ":00+08:00");
  if (!Number.isFinite(timestamp)) return NaN;
  const normalized = new Date(timestamp + 8 * 60 * 60 * 1000).toISOString().slice(0, 16);
  return normalized === value ? timestamp : NaN;
}

export function chooseVersion(memo, entry, now = Date.now()) {
  const officialEnd = Date.parse(entry?.endsAt);
  const officialCurrent = !Number.isFinite(officialEnd) || officialEnd > now;
  const officialTitle = officialCurrent && entry?.version ? entry.title || `版本 ${entry.version}` : "";
  const manualEnd = manualEndTimestamp(memo.manualVersion?.end);
  if (officialTitle && officialEnd > now) {
    return { title: officialTitle, end: officialEnd, kind: entry.kind, source: entry.source };
  }
  if (memo.manualVersion?.name && manualEnd > now) {
    return { title: memo.manualVersion.name, end: manualEnd, kind: "manual" };
  }
  return { title: officialTitle, end: NaN, source: entry?.source };
}

export async function describeVersion(memo) {
  const game = gameForName(memo.name);
  const data = game ? await versionData().catch(() => ({})) : {};
  const version = chooseVersion(memo, data[game?.id]);
  if (!Number.isFinite(version.end)) {
    return `${memo.name}${version.title ? `（${version.title}）` : ""}目前沒有完整的結束時間。可以在「版本倒數」補填。`;
  }
  const label = version.kind === "maintenance" ? "下版維護開始" : "預定結束";
  return `${memo.name} · ${version.title}\n${label}：${taipei.format(version.end)}（台灣時間）\n還有 ${formatVersionCountdown(version.end - Date.now())}`;
}

function formatVersionCountdown(milliseconds) {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(total / 86400);
  const clock = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((value) => String(value).padStart(2, "0")).join(":");
  return days ? `${days} 天 ${clock}` : clock;
}

export function tickVersionCountdowns(now = Date.now()) {
  for (const { element, edit, end } of clocks) {
    element.textContent = end <= now ? "已結束" : formatVersionCountdown(end - now);
    if (end <= now) edit.hidden = false;
  }
}

function makeRow(memo, entry, editVersion, unavailable) {
  const row = document.createElement("li");
  row.className = "version-row";
  const name = document.createElement("h3");
  name.textContent = memo.name;
  const detail = document.createElement("p");
  const countdown = document.createElement("strong");
  countdown.className = "version-countdown";
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "quiet outline";
  edit.textContent = "補填版本";
  edit.setAttribute("aria-label", `補填 ${memo.name} 的版本資料`);
  edit.addEventListener("click", () => editVersion(memo));
  const { title, end, kind, source } = chooseVersion(memo, entry);
  edit.hidden = Number.isFinite(end) && kind !== "manual";
  if (Number.isFinite(end)) {
    const label = kind === "maintenance" ? "下版維護開始" : kind === "manual" ? "手動填寫的結束時間" : "官方版本結束";
    detail.textContent = `${title} · ${label} ${taipei.format(end)}`;
    edit.textContent = "修改版本";
    clocks.push({ element: countdown, edit, end });
  } else {
    const message = unavailable ? "暫時讀不到官方資料，請手動補填。" : "缺少可確認的版本資料，請手動補填。";
    detail.textContent = title ? `${title} · ${message}` : message;
  }
  if (source?.startsWith("https://") && /^https:\/\/(genshin|hsr|zenless)\.hoyoverse\.com\//.test(source)) {
    const link = document.createElement("a");
    link.href = source;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "官方公告";
    detail.append("　", link);
  }
  const content = document.createElement("div");
  content.append(name, detail);
  const actions = document.createElement("div");
  actions.className = "version-actions";
  actions.append(countdown, edit);
  row.append(content, actions);
  return row;
}

export function renderVersions(memos, editVersion, onRendered) {
  const current = ++generation;
  clocks = [];
  list.replaceChildren();
  empty.hidden = false;
  empty.textContent = memos.length ? "正在查詢官方版本資料…" : "新增遊戲後就會出現在這裡。";
  if (!memos.length) return;
  const gamesByMemo = memos.map((memo) => gameForName(memo.name));
  const request = gamesByMemo.some(Boolean) ? versionData() : Promise.resolve({});
  const render = (data, unavailable = false) => {
    if (current !== generation) return;
    empty.hidden = true;
    list.replaceChildren(...memos.map((memo, index) => {
      const game = gamesByMemo[index];
      return makeRow(memo, data[game?.id], editVersion, unavailable && Boolean(game));
    }));
    tickVersionCountdowns();
    onRendered();
  };
  request.then((data) => render(data), () => render({}, true));
}
