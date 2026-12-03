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

function showVersion(target, game, entry, showCheck) {
  const timestamp = Date.parse(entry?.endsAt);
  const hasDate = timestamp > Date.now();
  const label = entry?.kind === "maintenance" ? "下版維護開始" : "版本結束";
  const version = entry?.version && !(timestamp <= Date.now()) ? ` ${entry.version}` : "";
  target.textContent = hasDate
    ? `${game.name}${version} · ${label} ${taipei.format(timestamp)}（台灣時間）`
    : `${game.name}${version} · 暫無可確認的版本結束時間`;
  if (!entry?.source) return;
  const source = document.createElement("a");
  source.href = entry.source;
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  source.textContent = "官方公告";
  target.append("　", source);
  if (showCheck && Number.isFinite(Date.parse(entry.checkedAt))) {
    const checked = document.createElement("small");
    checked.textContent = `最近查核 ${taipei.format(Date.parse(entry.checkedAt))}（台灣時間）`;
    target.append(checked);
  }
}

export function attachMemoVersion(name, target) {
  const game = gameForName(name);
  if (!game) return;
  target.hidden = false;
  target.textContent = "正在查詢版本…";
  versionData().then((data) => showVersion(target, game, data[game.id], false))
    .catch(() => { target.textContent = "版本資料暫時無法載入"; });
}

const search = document.getElementById("version-form");
const input = document.getElementById("version-name");
const result = document.getElementById("version-result");
const button = document.getElementById("version-submit");

search.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = input.value.trim();
  if (!name) return;
  const game = gameForName(name);
  if (!game) {
    result.textContent = "這款遊戲尚未接入自動查詢。";
    const link = document.createElement("a");
    link.href = "https://www.google.com/search?q=" + encodeURIComponent(`${name} 官方 版本 更新 維護公告`);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "搜尋官方公告";
    result.append("　", link);
    return;
  }
  button.disabled = true;
  result.textContent = "正在讀取官方版本資料…";
  try {
    const data = await versionData();
    showVersion(result, game, data[game.id], true);
  } catch {
    result.textContent = "版本資料暫時無法載入，請稍後再試。";
  } finally {
    button.disabled = false;
  }
});
