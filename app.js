import { firebaseConfig } from "./firebase-config.js";
import { clearChat, updateChatMemos } from "./planner.js?v=chat";
import { manualEndTimestamp, renderVersions, tickVersionCountdowns } from "./versions.js?v=chat";
import { startLineLogin } from "./line-login.js";

const byId = (id) => document.getElementById(id);
const form = byId("memo-form");
const nameInput = byId("name");
const timeInput = byId("time");
const manualVersion = byId("manual-version");
const manualTitle = byId("manual-title");
const manualEnd = byId("manual-end");
const noteInput = byId("note");
const submit = byId("submit");
const cancel = byId("cancel");
const list = byId("memos");
const empty = byId("empty");
const status = byId("storage-status");
const feedback = byId("feedback");
const storageKey = "daily-save-game-memos-v1";
const day = 24 * 60 * 60 * 1000;
const taiwanOffset = 8 * 60 * 60 * 1000;
const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

let store;
let memos = [];
let editingId = null;
let busy = false;
let ready = false;
let stopListening;
let accountBusy = false;
const countdowns = byId("countdowns");
let countdownRows = [];
let countdownOrder = [];

function localStore() {
  let onChange;
  const read = () => JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  function write(records) {
    localStorage.setItem(storageKey, JSON.stringify(records));
    onChange(records, false);
  }
  return {
    listen(callback) {
      onChange = callback;
      callback(read(), false);
      window.addEventListener("storage", (event) => {
        if (event.key === storageKey || event.key === null) callback(read(), false);
      });
    },
    save(id, memo) {
      write([...read().filter((record) => record.id !== id), { ...memo, id }]);
    },
    remove(id) {
      write(read().filter((record) => record.id !== id));
    },
  };
}

function timeUntil(time, now) {
  const [hour, minute] = time.split(":").map(Number);
  const elapsedToday = (now + taiwanOffset) % day;
  const refreshAt = (hour * 60 + minute) * 60 * 1000;
  return (refreshAt - elapsedToday + day) % day;
}

function formatCountdown(remaining) {
  const seconds = Math.ceil(remaining / 1000);
  return [
    Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60,
  ].map((part) => String(part).padStart(2, "0")).join(":");
}

function updateCountdowns(now = Date.now()) {
  const ordered = countdownRows.map((entry) => ({ entry, remaining: timeUntil(entry.time, now) }))
    .sort((a, b) => a.remaining - b.remaining);
  for (const { entry, remaining } of ordered) {
    entry.value.textContent = formatCountdown(remaining);
  }
  if (ordered.length === countdownOrder.length && ordered.every(({ entry }, index) => entry.row === countdownOrder[index])) {
    return;
  }
  countdownOrder = ordered.map(({ entry }) => entry.row);
  countdowns.replaceChildren(...countdownOrder);
}

function renderCountdowns() {
  countdownRows = memos.map((memo) => {
    const row = byId("countdown-template").content.firstElementChild.cloneNode(true);
    row.querySelector("strong").textContent = memo.name;
    row.querySelector(".refresh-time").textContent = `每日 ${memo.time}`;
    return { row, time: memo.time, value: row.querySelector(".countdown-value") };
  });
  byId("countdown-empty").hidden = memos.length > 0;
  updateCountdowns();
}

function announce(message) {
  feedback.textContent = message;
  feedback.hidden = !message;
}

function setControls() {
  submit.disabled = !ready || busy || accountBusy;
  cancel.disabled = busy || accountBusy;
  for (const button of list.querySelectorAll("button")) button.disabled = submit.disabled;
  for (const button of byId("version-list").querySelectorAll("button")) button.disabled = submit.disabled;
  for (const id of ["google-in", "google-out", "guest-in"]) byId(id).disabled = accountBusy || busy;
}

function render() {
  const rows = document.createDocumentFragment();
  for (const memo of memos) {
    const row = byId("memo-template").content.cloneNode(true);
    row.querySelector("time").dateTime = memo.time;
    row.querySelector("time").textContent = memo.time;
    row.querySelector("h3").textContent = memo.name;
    row.querySelector(".memo-note").textContent = memo.note;
    const edit = row.querySelector(".edit");
    const remove = row.querySelector(".delete");
    edit.setAttribute("aria-label", `編輯 ${memo.name}`);
    remove.setAttribute("aria-label", `刪除 ${memo.name}`);
    edit.addEventListener("click", () => editMemo(memo));
    remove.addEventListener("click", () => deleteMemo(memo));
    rows.append(row);
  }
  list.replaceChildren(rows);
  empty.hidden = memos.length > 0;
  empty.textContent = store ? "清單還是空的。新增第一款遊戲吧！" : "登入 Google 或開啟訪客清單即可開始。";
  byId("count").textContent = `${memos.length} 款遊戲`;
  setControls();
  renderCountdowns();
  updateChatMemos(memos);
  renderVersions(memos, (memo) => editMemo(memo, true), setControls);
}

function editMemo(memo, editVersion = false) {
  editingId = memo.id;
  nameInput.value = memo.name;
  timeInput.value = memo.time;
  noteInput.value = memo.note;
  manualTitle.value = memo.manualVersion?.name ?? "";
  manualEnd.value = memo.manualVersion?.end ?? "";
  manualVersion.open = editVersion || Boolean(memo.manualVersion);
  byId("form-title").textContent = "編輯遊戲";
  submit.textContent = "儲存變更";
  cancel.hidden = false;
  announce("");
  (editVersion ? (manualTitle.value ? manualEnd : manualTitle) : nameInput).focus();
}

function resetForm() {
  editingId = null;
  form.reset();
  manualVersion.open = false;
  byId("form-title").textContent = "新增遊戲";
  submit.textContent = "＋ 新增備忘錄";
  cancel.hidden = true;
}

async function changeMemo(action, success) {
  busy = true;
  setControls();
  announce("正在儲存變更…");
  try {
    await action();
    success();
  } catch {
    announce("儲存失敗。請確認連線或瀏覽器的儲存設定後再試。");
  } finally {
    busy = false;
    setControls();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready || busy || accountBusy) return;
  const memo = { name: nameInput.value.trim(), time: timeInput.value, note: noteInput.value.trim() };
  if (!memo.name || !validTime.test(memo.time)) {
    announce("請輸入遊戲名稱和 24 小時制刷新時間，例如 23:00。");
    (!memo.name ? nameInput : timeInput).focus();
    return;
  }
  const versionName = manualTitle.value.trim();
  const end = manualEnd.value;
  if (versionName || end) {
    if (!versionName || !Number.isFinite(manualEndTimestamp(end))) {
      manualVersion.open = true;
      const field = !versionName ? manualTitle : manualEnd;
      field.setCustomValidity("請同時填寫版本名稱與有效的台灣時間。");
      field.reportValidity();
      field.setCustomValidity("");
      return;
    }
    memo.manualVersion = { name: versionName, end };
  }
  const wasEditing = editingId !== null;
  const id = editingId ?? crypto.randomUUID();
  changeMemo(() => store.save(id, memo), () => {
    resetForm();
    announce(wasEditing ? "已更新備忘錄。" : "已新增備忘錄。");
    nameInput.focus();
  });
});

function deleteMemo(memo) {
  if (!ready || busy || accountBusy || !window.confirm(`要刪除「${memo.name}」的備忘錄嗎？`)) return;
  changeMemo(() => store.remove(memo.id), () => {
    if (editingId === memo.id) resetForm();
    announce("已刪除備忘錄。");
    nameInput.focus();
  });
}

cancel.addEventListener("click", () => {
  resetForm();
  announce("");
  nameInput.focus();
});

function showStorageError(error) {
  ready = false;
  setControls();
  status.textContent = firebaseConfig ? "Firebase 連線失敗" : "瀏覽器儲存無法使用";
  empty.textContent = "讀取失敗。請重新整理頁面再試。";
  announce(firebaseConfig ? "請確認網路連線與 Firebase 專案設定。" : "請確認瀏覽器允許此網站儲存資料。");
  console.error("Memo storage error", error);
}

function switchStore(nextStore) {
  stopListening?.();
  stopListening = undefined;
  store = nextStore;
  ready = false;
  memos = [];
  resetForm();
  announce("");
  render();
  clearChat();
  status.textContent = store ? "正在讀取資料…" : "尚未開啟清單";
  if (!store) return;
  empty.textContent = "正在讀取清單…";
  stopListening = store.listen((records, syncing) => {
      if (store !== nextStore) return;
      status.textContent = firebaseConfig
        ? (syncing ? "Firebase 同步中" : "Firebase 已連線")
        : "本機模式 · 資料存於此瀏覽器";
      memos = records.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name, "zh-Hant"));
      ready = true;
      render();
    }, (error) => {
      if (store === nextStore) showStorageError(error);
    });
}

function showAccount(user, guest = false) {
  byId("account-name").textContent = user?.displayName || (user ? "Google 使用者" : guest ? "訪客清單" : "尚未登入");
  const photo = byId("account-photo");
  photo.hidden = !user?.photoURL;
  if (user?.photoURL) photo.src = user.photoURL;
  else photo.removeAttribute("src");
  byId("google-in").hidden = Boolean(user);
  byId("google-out").hidden = !user;
  byId("guest-in").hidden = Boolean(user) || guest;
  byId("account-info").textContent = user
    ? "使用同一個 Google 帳戶即可開啟這份清單。"
    : guest ? "訪客清單保留在此瀏覽器的訪客身分；Google 帳戶有自己的清單。"
      : "使用 Google 同步清單，或開啟此瀏覽器原有的訪客清單。";
}

async function accountAction(action) {
  if (accountBusy || busy) return;
  accountBusy = true;
  setControls();
  byId("account-info").textContent = "正在處理帳戶操作…";
  try {
    await action();
  } catch (error) {
    const messages = {
      "auth/popup-closed-by-user": "已取消登入，可以隨時再試。",
      "auth/cancelled-popup-request": "已取消登入，可以隨時再試。",
      "auth/popup-blocked": "彈出視窗遭封鎖。請允許彈出視窗後再試。",
      "auth/unauthorized-domain": "這個網址尚未通過 Google 登入設定，請確認你使用的是正式網址。",
      "auth/operation-not-allowed": "Firebase 尚未啟用這個登入方式。",
      "auth/web-storage-unsupported": "瀏覽器目前不允許儲存登入狀態，請用 Chrome 或 Edge 開啟正式網址。",
    };
    byId("account-info").textContent = messages[error.code] ?? "帳戶操作失敗。請確認網路連線後再試。";
  } finally {
    accountBusy = false;
    setControls();
  }
}

async function start() {
  try {
    if (!firebaseConfig) {
      byId("account-name").textContent = "本機模式";
      byId("account-info").textContent = "備忘錄儲存在此瀏覽器。";
      byId("google-in").hidden = true;
      switchStore(localStore());
      return;
    }
    const { connectFirebase } = await import("./firebase-store.js");
    const account = await connectFirebase(firebaseConfig);
    let accountVersion = 0;
    byId("google-in").addEventListener("click", () => accountAction(() => account.signIn()));
    byId("google-out").addEventListener("click", () => accountAction(() => account.signOut()));
    byId("guest-in").addEventListener("click", () => accountAction(async () => {
      const version = accountVersion;
      const guest = await account.openGuest();
      if (version !== accountVersion) return;
      showAccount(null, true);
      switchStore(guest);
    }));
    account.watchGoogle((user, userStore) => {
      accountVersion++;
      showAccount(user);
      switchStore(userStore);
    });
  } catch (error) {
    byId("account-name").textContent = "帳戶服務暫時無法使用";
    showStorageError(error);
  }
}

setInterval(() => {
  updateCountdowns();
  tickVersionCountdowns();
}, 1000);
start();
startLineLogin();
