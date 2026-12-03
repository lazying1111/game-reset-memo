const button = document.getElementById("make-plan");
const status = document.getElementById("plan-status");
const items = document.getElementById("plan-items");
const demo = [
  { name: "範例遊戲 A", time: "05:00", note: "每日簽到、領登入獎勵" },
  { name: "範例遊戲 B", time: "08:30", note: "清每日任務、打副本" },
  { name: "範例遊戲 C", time: "23:50", note: "消耗體力、刷材料" },
];
let records = [];
let worker;

function setStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

export function clearPlan() {
  worker?.terminate();
  worker = undefined;
  button.disabled = false;
  items.replaceChildren();
  setStatus("");
}

export function updatePlanButton(memos) {
  records = memos;
  button.textContent = memos.length ? "產生我的任務順序" : "試用範例";
}

button.addEventListener("click", () => {
  clearPlan();
  const sample = records.length === 0;
  const source = sample ? demo : records;
  const currentMinute = (Math.floor(Date.now() / 60000) + 480) % 1440;
  button.disabled = true;
  setStatus("正在整理任務…");
  const fail = () => {
    clearPlan();
    setStatus("小幫手無法載入，請重新整理後再試。");
  };
  try {
    worker = new Worker(new URL("./planner-model.js", import.meta.url), { type: "module" });
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      clearPlan();
      setStatus(sample ? "範例結果，未加入你的清單。" : "已依距離刷新時間排序，請確認分類是否符合備註。");
      for (const memo of data) {
        const row = document.createElement("li");
        const title = document.createElement("strong");
        const note = document.createElement("p");
        title.textContent = `${memo.name} · ${memo.category} · ${memo.time} 刷新`;
        note.textContent = memo.note || "沒有備註，可先補上想做的事。";
        row.append(title, note);
        items.append(row);
      }
    };
    worker.postMessage({ memos: source, currentMinute });
  } catch {
    fail();
  }
});
