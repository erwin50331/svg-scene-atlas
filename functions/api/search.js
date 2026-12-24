/* 語意搜尋：GET /api/search?q=想看雪
   把訪客的話和每組作品的文字都轉成向量，回傳意思最接近的作品編號。
   作品的向量第一次用到時才計算，之後放在記憶體與 Cloudflare 快取；作品文字一改就自動重算。
   這支程式失敗時（額度用完、斷線），前端會退回情境詞比對，關鍵字搜尋不受影響。 */
const MODEL = "@cf/google/embeddinggemma-2";
const MAX_Q = 60;        // 查詢最多字數
const MAX_HITS = 18;     // 最多回傳幾組
const MIN_SCORE = 0;     // 低於這個分數視為不相關
const SPREAD = 1;        // 比第一名低超過這個差距就不列

let memo = null;         // { key, ids, vecs }：同一台機器重複使用

const json = (data, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache } });

function unit(v) {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
async function embed(env, input) {
  const out = await env.AI.run(MODEL, { input });
  return out.data.map((d) => unit(d.embedding));
}
async function sha(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadDocs({ request, env, waitUntil }) {
  const res = await env.ASSETS.fetch(new URL("/data/search-docs.json", request.url));
  if (!res.ok) throw new Error("docs " + res.status);
  const raw = await res.text();
  const key = await sha(MODEL + raw);
  if (memo && memo.key === key) return memo;

  const cacheKey = new URL("/api/__vectors/" + key, request.url).href;
  const hit = await caches.default.match(cacheKey);
  if (hit) return (memo = await hit.json());

  const docs = JSON.parse(raw);
  const batches = [];
  for (let i = 0; i < docs.length; i += 40) batches.push(docs.slice(i, i + 40).map((d) => "title: none | text: " + d.text));
  const vecs = (await Promise.all(batches.map((b) => embed(env, b)))).flat().map((v) => v.map((x) => +x.toFixed(5)));
  memo = { key, ids: docs.map((d) => d.id), vecs };
  waitUntil(caches.default.put(cacheKey, json(memo, 200, "public, max-age=2592000")));
  return memo;
}

export async function onRequestGet(context) {
  const q = (new URL(context.request.url).searchParams.get("q") || "").trim().slice(0, MAX_Q);
  if (!q) return json({ error: "缺少 q" }, 400);
  try {
    const [docs, [qv]] = await Promise.all([loadDocs(context), embed(context.env, ["task: search result | query: " + q])]);
    const ranked = docs.vecs
      .map((v, i) => [docs.ids[i], v.reduce((s, x, j) => s + x * qv[j], 0)])
      .sort((a, b) => b[1] - a[1]);
    const floor = Math.max(MIN_SCORE, ranked[0][1] - SPREAD);
    const hits = ranked.filter((r) => r[1] >= floor).slice(0, MAX_HITS).map(([id, s]) => [id, +s.toFixed(3)]);
    return json({ q, hits }, 200, "public, max-age=3600");
  } catch (e) {
    console.error(e);
    return json({ error: "語意搜尋暫時無法使用" }, 503);
  }
}
