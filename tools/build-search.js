#!/usr/bin/env node
/* 產生語意搜尋要用的作品文字 data/search-docs.json（由 build-seo.js 結尾自動呼叫，也可單獨執行）。
   來源：data/scenes.js 的名稱、地點、風格、題材、介紹，加上 data/search-words.json 的情境詞。
   新作品沒寫情境詞也搜得到，只是心情、用途這類問法會比較不準。 */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
global.window = global.window || {};
if (!window.SCENES) require(path.join(ROOT, "data/scenes.js"));
const words = JSON.parse(fs.readFileSync(path.join(ROOT, "data/search-words.json"), "utf8"));
const docs = window.SCENES.filter(Boolean).map((s) => ({
  id: s.id,
  text: [`${s.title}（${s.place || ""}）`, s.style, (s.tags || []).join("、"), s.summary, words[s.id]].filter(Boolean).join("。"),
}));
const missing = docs.filter((d) => !words[d.id]).map((d) => d.id);
fs.writeFileSync(path.join(ROOT, "data/search-docs.json"), JSON.stringify(docs, null, 0).replace(/\},\{/g, "},\n{") + "\n");
console.log(`完成：data/search-docs.json（${docs.length} 組）` + (missing.length ? `；還沒寫情境詞：${missing.join("、")}` : ""));
