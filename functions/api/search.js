/* 語意搜尋：GET /api/search?q=想看雪  →  { hits: [["SC-15", 0.74], …] }
   把訪客的話轉成向量，再和每組作品的「整段介紹」與「每個情境詞」比對，回傳意思最接近的作品。
   作品文字的向量優先讀 data/search-vectors.bin；還沒有的（新作品）由這裡補算，放在記憶體與 Cloudflare 快取。
   這支程式失敗時（額度用完、斷線），前端會改用情境詞比對，關鍵字搜尋不受影響。 */
const MODEL = "@cf/baai/bge-m3", DIM = 1024, BATCH = 100;
const MAX_Q = 60;          // 查詢最多字數
const MAX_HITS = 12;       // 最多回傳幾組
const W_DOC = 0.3;         // 整段介紹的比重，其餘給情境詞
const MIN_SCORE = 0.56;    // 低於這個分數視為不相關（亂打的字大多在 0.54 以下）
const LITERAL = 0.85;      // 句子裡直接講到某個情境詞（「我想去日本玩」的日本），至少給這個分數
const SPREAD = 0.09;       // 比第一名低超過這個差距就不列

let memo = null;           // { raw, data, vecs, norms }：同一台機器重複使用

const json = (data, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache } });

async function embed(env, text) {
  const out = await env.AI.run(MODEL, { text });
  if (!out || !Array.isArray(out.data) || out.data.length !== text.length) throw new Error("embedding 回傳格式不符");
  return out.data;
}
// 壓成 int8：每個向量用自己的最大值縮放，比對時再除以長度
function pack(vecs) {
  const buf = new Int8Array(vecs.length * DIM);
  vecs.forEach((v, i) => {
    let max = 1e-9;
    for (const x of v) if (Math.abs(x) > max) max = Math.abs(x);
    for (let j = 0; j < DIM; j++) buf[i * DIM + j] = Math.round((v[j] / max) * 127);
  });
  return buf;
}
async function sha(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// 還沒有現成向量的文字：先看快取，沒有才計算
async function missingVectors({ request, env, waitUntil }, texts) {
  if (!texts.length) return new Int8Array(0);
  const key = new URL("/api/__vectors/" + (await sha(MODEL + JSON.stringify(texts))), request.url).href;
  const hit = await caches.default.match(key);
  if (hit) return new Int8Array(await hit.arrayBuffer());
  const jobs = [];
  for (let i = 0; i < texts.length; i += BATCH) jobs.push(embed(env, texts.slice(i, i + BATCH)).then(pack));
  const parts = await Promise.all(jobs);
  const all = new Int8Array(texts.length * DIM);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  waitUntil(caches.default.put(key, new Response(all, { headers: { "cache-control": "public, max-age=2592000" } })));
  return all;
}

async function load(context) {
  const asset = (p) => context.env.ASSETS.fetch(new URL(p, context.request.url));
  if (memo) return memo;
  const res = await asset("/data/search-docs.json");
  if (!res.ok) throw new Error("search-docs " + res.status);
  const data = await res.json();
  const n = data.strings.length;
  const vecs = new Int8Array(n * DIM), todo = [];
  if (data.at.some((x) => x >= 0)) {
    const bin = await asset("/data/search-vectors.bin");
    if (!bin.ok) throw new Error("search-vectors " + bin.status);
    const old = new Int8Array(await bin.arrayBuffer());
    data.at.forEach((x, i) => { if (x >= 0) vecs.set(old.subarray(x * DIM, (x + 1) * DIM), i * DIM); });
  }
  data.at.forEach((x, i) => { if (x < 0) todo.push(i); });
  const fresh = await missingVectors(context, todo.map((i) => data.strings[i]));
  todo.forEach((i, k) => vecs.set(fresh.subarray(k * DIM, (k + 1) * DIM), i * DIM));
  const norms = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * DIM, e = j + DIM; j < e; j++) s += vecs[j] * vecs[j]; norms[i] = Math.sqrt(s) || 1; }
  return (memo = { data, vecs, norms, fresh, count: todo.length });
}

export async function onRequestGet(context) {
  const params = new URL(context.request.url).searchParams;
  try {
    // 給 tools/build-search.js --vectors 用：只會回傳本站作品文字的向量
    if (params.has("missing")) {
      const m = await load(context);
      return new Response(m.fresh, { headers: { "content-type": "application/octet-stream", "x-count": String(m.count), "cache-control": "no-store" } });
    }
    const q = (params.get("q") || "").trim().slice(0, MAX_Q);
    if (!q) return json({ error: "缺少 q" }, 400);
    const [m, [qv]] = await Promise.all([load(context), embed(context.env, [q])]);
    const qn = Math.hypot(...qv) || 1, n = m.data.strings.length;
    const sim = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0, o = i * DIM; j < DIM; j++) s += m.vecs[o + j] * qv[j]; sim[i] = s / (m.norms[i] * qn); }
    const said = q.toLowerCase();
    m.data.strings.forEach((t, i) => { if (t.length > 1 && t.length < 12 && said.includes(t.toLowerCase())) sim[i] = Math.max(sim[i], LITERAL); });
    const ranked = m.data.scenes.map((s) => {
      let a = 0, b = 0;    // 最像與次像的情境詞
      for (const w of s.words) { const x = sim[w]; if (x > a) { b = a; a = x; } else if (x > b) b = x; }
      return [s.id, W_DOC * sim[s.doc] + (1 - W_DOC) * (0.8 * a + 0.2 * b)];
    }).sort((x, y) => y[1] - x[1]);
    const floor = Math.max(MIN_SCORE, ranked[0][1] - SPREAD);
    const hits = ranked.filter((r) => r[1] >= floor).slice(0, MAX_HITS).map(([id, s]) => [id, +s.toFixed(3)]);
    return json({ q, hits }, 200, "public, max-age=3600");
  } catch (e) {
    console.error(e);
    return json({ error: "語意搜尋暫時無法使用" }, 503);
  }
}
