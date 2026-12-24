// 臨時測試用：比較各 embedding 模型，過了期限就自動失效，不會上線
export async function onRequestPost({ request, env }) {
  if (Date.now() > Date.parse("2026-12-24T08:00:00Z")) return new Response("expired", { status: 410 });
  const { model, input } = await request.json();
  if (!["@cf/baai/bge-m3", "@cf/qwen/qwen3-embedding-0.6b", "@cf/google/embeddinggemma-2"].includes(model) || !Array.isArray(input) || input.length > 20) return new Response("bad", { status: 400 });
  try { return Response.json(await env.AI.run(model, model.includes("bge-m3") ? { text: input } : { input })); }
  catch (e) { return Response.json({ error: String(e) }, { status: 502 }); }
}
