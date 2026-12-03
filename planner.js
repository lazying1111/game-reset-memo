import { buildPlan } from "./planner-model.js";
import { describeVersion } from "./versions.js?v=chat";

const toggle = document.getElementById("chat-toggle");
const panel = document.getElementById("assistant-chat");
const close = document.getElementById("chat-close");
const form = document.getElementById("chat-form");
const input = document.getElementById("chat-question");
const log = document.getElementById("chat-log");
const send = document.getElementById("chat-send");
const prompts = panel.querySelectorAll("[data-question]");
let records = [];
let selectedId;
let pending = false;
let generation = 0;

function message(role, text) {
  const bubble = document.createElement("p");
  bubble.className = "chat-message chat-" + role;
  const sender = document.createElement("span");
  sender.className = "sr-only";
  sender.textContent = role === "user" ? "你：" : "AI 小助理：";
  bubble.append(sender, text);
  log.append(bubble);
  log.scrollTop = log.scrollHeight;
}

function setPending(value) {
  pending = value;
  send.disabled = value;
  for (const button of prompts) button.disabled = value;
}

export function clearChat() {
  generation++;
  selectedId = undefined;
  setPending(false);
  input.value = "";
  log.replaceChildren();
  message("assistant", "你好！可以問我哪款遊戲最快刷新、版本何時結束，或請我整理今日任務。");
}

export function updateChatMemos(memos) {
  records = memos;
}

function showChat(open) {
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "關閉 AI 小助理" : "開啟 AI 小助理");
  (open ? input : toggle).focus();
}

const normalize = (text) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

async function reply(question) {
  const text = normalize(question);
  const match = records.filter((memo) => text.includes(normalize(memo.name)) && normalize(memo.name))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (match) selectedId = match.id;
  const versionQuestion = /版本|維護|結束|version/.test(text);
  const nextQuestion = /下一|最早|最快|先玩|先做/.test(text);
  const target = nextQuestion ? match : match ?? records.find((memo) => memo.id === selectedId);
  if (!records.length) return "你的清單目前是空的。開啟清單並新增遊戲後，就可以問我刷新時間、版本倒數或任務。";
  if (versionQuestion) {
    const games = target ? [target] : records.slice(0, 6);
    const answers = await Promise.all(games.map(describeVersion));
    return answers.join("\n\n") + (records.length > games.length && !target ? "\n\n也可以輸入遊戲名稱單獨查詢。" : "");
  }
  const now = (Math.floor(Date.now() / 60000) + 480) % 1440;
  const plan = buildPlan(target ? [target] : records, now);
  if (/任務|整理|建議|要做|先做|先玩|備註|順序/.test(text)) {
    return plan.slice(0, 8).map((memo) =>
      memo.name + " · " + memo.time + "\n" + (memo.note ? memo.category + "｜" + memo.note : "還沒有任務備註。")
    ).join("\n\n") + (plan.length > 8 ? "\n\n先列出最早刷新的 8 款遊戲。" : "");
  }
  if (target || /刷新|更新|幾點|時間|倒數/.test(text)) {
    const next = plan[0];
    return next.name + " 每天 " + next.time + " 刷新（台灣時間）。" + (target && target.note ? "\n備註：" + target.note : "");
  }
  return "我可以查你的遊戲清單。試試「下一次什麼時候刷新？」、「幫我整理今日任務」，或輸入遊戲名稱加上「版本何時結束」。";
}

async function ask(question) {
  const clean = question.trim();
  if (pending || !clean) return;
  const current = generation;
  input.value = "";
  message("user", clean);
  setPending(true);
  try {
    const answer = await reply(clean);
    if (generation === current) message("assistant", answer);
  } catch {
    if (generation === current) message("assistant", "暫時無法整理這個問題，請稍後再試。");
  } finally {
    if (generation === current) setPending(false);
  }
}

toggle.addEventListener("click", () => showChat(panel.hidden));
close.addEventListener("click", () => showChat(false));
panel.addEventListener("keydown", (event) => {
  if (event.key === "Escape") showChat(false);
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  ask(input.value);
});
for (const button of prompts) button.addEventListener("click", () => ask(button.dataset.question));
clearChat();
