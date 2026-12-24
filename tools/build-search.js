#!/usr/bin/env node
/* 語意搜尋的資料（由 build-seo.js 結尾自動呼叫，也可單獨執行）
     node tools/build-search.js             更新 data/search-docs.json
     node tools/build-search.js --vectors   另外向正式站拿新文字的向量，存進 data/search-vectors.bin（選用，讓第一次搜尋更快）
   來源：data/scenes.js 的名稱、地點、風格、題材、介紹，加上 data/search-words.json 的情境詞。
   新作品沒寫情境詞也搜得到，只是心情、用途這類問法會比較不準。
   strings＝要轉成向量的每段文字；at＝它在 search-vectors.bin 裡的第幾筆，-1 表示還沒有（函式會自己補算）。 */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), DIM = 1024;
const API = process.env.SEARCH_API || "https://svg-scene-atlas.pages.dev/api/search";
const DOCS = path.join(ROOT, "data/search-docs.json"), BIN = path.join(ROOT, "data/search-vectors.bin");
global.window = global.window || {};
if (!window.SCENES) require(path.join(ROOT, "data/scenes.js"));
const words = JSON.parse(fs.readFileSync(path.join(ROOT, "data/search-words.json"), "utf8"));
const listOf = (s) => (words[s.id] || [s.region, ...(s.tags || [])].filter(Boolean).join(" ")).split(/\s+/).filter(Boolean);

function build() {
  const old = fs.existsSync(DOCS) ? JSON.parse(fs.readFileSync(DOCS, "utf8")) : { strings: [], at: [] };
  const had = new Map(fs.existsSync(BIN) ? old.strings.map((t, i) => [t, old.at[i]]) : []);
  const strings = [], index = new Map();
  const add = (t) => { if (!index.has(t)) { index.set(t, strings.length); strings.push(t); } return index.get(t); };
  const scenes = window.SCENES.filter(Boolean).map((s) => ({
    id: s.id,
    doc: add([`${s.title}（${s.place || ""}）`, s.style, (s.tags || []).join("、"), s.summary, listOf(s).join(" ")].filter(Boolean).join("。")),
    words: listOf(s).map(add),
  }));
  const at = strings.map((t) => (had.has(t) ? had.get(t) : -1));
  const data = { scenes, strings, at };
  fs.writeFileSync(DOCS, `{"scenes":[\n${scenes.map((x) => JSON.stringify(x)).join(",\n")}\n],\n"strings":[\n${strings.map((x) => JSON.stringify(x)).join(",\n")}\n],\n"at":${JSON.stringify(at)}}\n`);
  const missing = scenes.filter((s) => !words[s.id]).map((s) => s.id);
  console.log(`完成：data/search-docs.json（${scenes.length} 組、${strings.length} 段文字，${at.filter((x) => x < 0).length} 段還沒有現成向量）` + (missing.length ? `；還沒寫情境詞：${missing.join("、")}` : ""));
  return data;
}

async function vectors(data) {
  const todo = data.at.map((x, i) => (x < 0 ? i : -1)).filter((i) => i >= 0);
  if (!todo.length) return console.log("向量都是最新的");
  const res = await fetch(API + "?missing=1");
  if (!res.ok) throw new Error("拿不到向量：" + res.status);
  const got = Buffer.from(await res.arrayBuffer());
  if (Number(res.headers.get("x-count")) !== todo.length || got.length !== todo.length * DIM) throw new Error("網站上的 search-docs.json 和這裡不同，先上線再執行 --vectors");
  // 重新整理成只留現在用得到的向量
  const oldBin = fs.existsSync(BIN) ? fs.readFileSync(BIN) : Buffer.alloc(0);
  const out = Buffer.alloc(data.strings.length * DIM);
  data.at.forEach((x, i) => x >= 0 && oldBin.copy(out, i * DIM, x * DIM, (x + 1) * DIM));
  todo.forEach((i, k) => got.copy(out, i * DIM, k * DIM, (k + 1) * DIM));
  fs.writeFileSync(BIN, out);
  const text = fs.readFileSync(DOCS, "utf8").replace(/"at":\[[^\]]*\]/, `"at":${JSON.stringify(data.strings.map((_, i) => i))}`);
  fs.writeFileSync(DOCS, text);
  console.log(`完成：data/search-vectors.bin（新增 ${todo.length} 段）`);
}

const data = build();
if (process.argv.includes("--vectors")) vectors(data).catch((e) => { console.error(e.message); process.exitCode = 1; });
