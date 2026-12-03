import { firebaseConfig } from "./firebase-config.js";

const byId = (id) => document.getElementById(id);
const form = byId("memo-form");
const nameInput = byId("name");
const timeInput = byId("time");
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

function renderCountdown() {
  const now = Date.now();
  const next = memos.reduce((closest, memo) => {
    const remaining = timeUntil(memo.time, now);
    return closest && closest.remaining <= remaining ? closest : { memo, remaining };
  }, null);
  if (!next) {
    byId("next-time").textContent = "--:--";
    byId("next-game").textContent = "新增遊戲後顯示倒數";
    return;
  }
  const seconds = Math.ceil(next.remaining / 1000);
  byId("next-time").textContent = [
    Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60,
  ].map((part) => String(part).padStart(2, "0")).join(":");
  byId("next-game").textContent = `${next.memo.name} · 每天 ${next.memo.time}`;
}

function announce(message) {
  feedback.textContent = message;
  feedback.hidden = !message;
}

function setControls() {
  submit.disabled = !ready || busy;
  cancel.disabled = busy;
  for (const button of list.querySelectorAll("button")) button.disabled = !ready || busy;
}

function render() {
  const rows = document.createDocumentFragment();
  for (const memo of memos) {
    const row = byId("memo-template").content.cloneNode(true);
    row.querySelector("time").dateTime = memo.time;
    row.querySelector("time").textContent = memo.time;
    row.querySelector("h3").textContent = memo.name;
    row.querySelector("p").textContent = memo.note;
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
  empty.textContent = "清單還是空的。新增第一款遊戲吧！";
  byId("count").textContent = `${memos.length} 款遊戲`;
  setControls();
  renderCountdown();
}

function editMemo(memo) {
  editingId = memo.id;
  nameInput.value = memo.name;
  timeInput.value = memo.time;
  noteInput.value = memo.note;
  byId("form-title").textContent = "編輯遊戲";
  submit.textContent = "儲存變更";
  cancel.hidden = false;
  announce("");
  nameInput.focus();
}

function resetForm() {
  editingId = null;
  form.reset();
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
  if (!ready || busy) return;
  const memo = { name: nameInput.value.trim(), time: timeInput.value, note: noteInput.value.trim() };
  if (!memo.name || !validTime.test(memo.time)) {
    announce("請輸入遊戲名稱和有效的刷新時間。");
    (!memo.name ? nameInput : timeInput).focus();
    return;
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
  if (!ready || busy || !window.confirm(`要刪除「${memo.name}」的備忘錄嗎？`)) return;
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

async function start() {
  try {
    if (firebaseConfig) {
      status.textContent = "正在連線至 Firebase";
      const { connectFirebase } = await import("./firebase-store.js");
      store = await connectFirebase(firebaseConfig);
    } else {
      store = localStore();
    }
    store.listen((records, syncing) => {
      status.textContent = firebaseConfig
        ? (syncing ? "Firebase 同步中" : "Firebase 已連線")
        : "本機模式 · 資料存於此瀏覽器";
      memos = records.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name, "zh-Hant"));
      ready = true;
      render();
    }, showStorageError);
  } catch (error) {
    showStorageError(error);
  }
}

setInterval(renderCountdown, 1000);
start();
