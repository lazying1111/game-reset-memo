const examples = [
  ["簽到獎勵", ["領登入獎勵 每日簽到", "簽到 領信箱禮物 上線領獎", "打卡領取免費補給", "daily login reward check in"]],
  ["每日任務", ["做每日委託 解每日任務", "打副本 通關 挑戰首領", "清任務 打王 完成日常", "daily quest mission dungeon boss"]],
  ["資源整理", ["消耗體力 砍樹挖礦", "收菜 採集素材 清背包", "花體力 刷材料 補充資源", "spend stamina farm materials inventory"]],
];

function features(text) {
  const words = text.toLowerCase().match(/[a-z]+|[\p{Script=Han}]+/gu) ?? [];
  return words.flatMap((word) => {
    if (/^[a-z]/.test(word)) return [word];
    const chars = [...word];
    return chars.slice(1).map((char, index) => chars[index] + char);
  });
}

// Multinomial naïve Bayes trained from the labeled phrases above.
const vocabulary = new Set();
const categories = examples.map(([label, phrases]) => {
  const counts = new Map();
  const terms = features(phrases.join(" "));
  for (const term of terms) {
    vocabulary.add(term);
    counts.set(term, (counts.get(term) ?? 0) + 1);
  }
  return { label, counts, size: terms.length };
});

function classify(note) {
  const terms = features(note).filter((term) => vocabulary.has(term));
  if (terms.length === 0) return "待確認";
  return categories.map(({ label, counts, size }) => ({
    label,
    score: terms.reduce((sum, term) => sum + Math.log(((counts.get(term) ?? 0) + 1) / (size + vocabulary.size)), 0),
  })).sort((a, b) => b.score - a.score)[0].label;
}

export function buildPlan(memos, currentMinute) {
  return memos.map(({ name, time, note }) => {
    const [hour, minute] = time.split(":").map(Number);
    return {
      name, time, note, category: classify(note),
      remaining: (hour * 60 + minute - currentMinute + 1440) % 1440,
    };
  }).sort((a, b) => a.remaining - b.remaining || a.name.localeCompare(b.name, "zh-Hant"));
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => self.postMessage(buildPlan(data.memos, data.currentMinute));
}
