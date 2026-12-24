#!/usr/bin/env node
/* =========================================================
   SEO 產生工具：讓搜尋引擎找得到每一組作品
   用法：在網站根目錄執行  node tools/build-seo.js
   新增或改版場景後重跑一次即可（要在 make-pure.py 之後跑，可以重複執行）。

   它會依 data/scenes.js 做四件事：
   1. sitemap.xml、robots.txt：告訴搜尋引擎有哪些頁面
   2. scenes/*.html：把 <title> 換成完整標題，並在後面加一段
      <!-- atlas-seo --> … <!-- /atlas-seo -->（描述、標準網址、分享圖、結構化資料）
   3. scenes/pure/*.html：同上，標準網址指回完整版（避免被當成重複內容）
   4. index.html：更新 <!-- atlas-seo-list --> 之間的作品清單與結構化資料

   使用者從網站下載 HTML 時，app.js 會把 atlas-seo 那一段拿掉，下載的檔案保持乾淨。
   ========================================================= */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://svg-scene-atlas.pages.dev";   // 正式網址（結尾不加 /）

/* ---------- 讀場景資料 ---------- */
global.window = {};
require(path.join(ROOT, "data/scenes.js"));
const SITE = window.SITE, SCENES = window.SCENES;
const OFF_MAP = window.OFF_MAP || ["原創地點"];      // 不是國家的 region 值
const SITE_NAME = SITE.name;                           // SVG 動畫圖鑑

/* ---------- 小工具 ---------- */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (s) => s.file.replace(/\.html$/, "");
const pageUrl = (s) => `${ORIGIN}/scenes/${slug(s)}`;  // Cloudflare Pages 的正式網址不帶 .html
const thumbUrl = (s, t) => `${ORIGIN}/thumbs/${s.id.toLowerCase()}-${t}.jpg`;
// 描述：取一句話介紹，太長就在句號或逗號處截斷
function describe(s) {
  const text = String(s.summary || "").replace(/\s+/g, " ").trim();
  if (text.length <= 150) return text;
  const cut = text.slice(0, 150), i = Math.max(cut.lastIndexOf("。"), cut.lastIndexOf("；"), cut.lastIndexOf("，"));
  return (i > 80 ? cut.slice(0, i) : cut) + "…";
}
// 標題：場景名稱｜地區・風格 SVG 動畫｜網站名稱
function titleOf(s) {
  const where = s.region && !OFF_MAP.includes(s.region) ? s.region + "・" : "";
  return `${s.title}｜${where}${s.style} SVG 動畫｜${SITE_NAME}`;
}
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

/* ---------- 1. sitemap.xml、robots.txt ---------- */
const newest = SCENES.map((s) => s.date).sort().pop();
const urls = [`  <url><loc>${ORIGIN}/</loc><lastmod>${newest}</lastmod></url>`].concat(SCENES.map((s) =>
  `  <url><loc>${pageUrl(s)}</loc><lastmod>${s.date}</lastmod>` +
  `<image:image><image:loc>${thumbUrl(s, "day")}</image:loc></image:image>` +
  `<image:image><image:loc>${thumbUrl(s, "night")}</image:loc></image:image></url>`));
fs.writeFileSync(path.join(ROOT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
  urls.join("\n") + `\n</urlset>\n`);
fs.writeFileSync(path.join(ROOT, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);

/* ---------- 2、3. 作品頁與純插畫版 ---------- */
const BLOCK_RE = /\n?<!-- atlas-seo -->[\s\S]*?<!-- \/atlas-seo -->/;
function seoBlock(s) {
  const d = esc(describe(s)), t = esc(titleOf(s)), u = pageUrl(s);
  return [
    "<!-- atlas-seo -->",
    "<!-- 給搜尋引擎與社群分享用的資訊，由 tools/build-seo.js 產生；拿去改作時可以整段刪掉 -->",
    `<meta name="description" content="${d}">`,
    `<link rel="canonical" href="${u}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:url" content="${u}">`,
    `<meta property="og:image" content="${thumbUrl(s, "day")}">`,
    `<meta property="og:image:width" content="960">`,
    `<meta property="og:image:height" content="360">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    jsonLd({
      "@context": "https://schema.org", "@type": "VisualArtwork",
      name: s.title, description: describe(s), url: u,
      image: [thumbUrl(s, "day"), thumbUrl(s, "night")],
      artform: "SVG 動畫", artMedium: s.style, datePublished: s.date, inLanguage: "zh-Hant",
      contentLocation: s.region && !OFF_MAP.includes(s.region) ? { "@type": "Place", name: s.place || s.region } : undefined,
      license: "https://creativecommons.org/licenses/by/4.0/",
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: ORIGIN + "/" },
    }),
    "<!-- /atlas-seo -->",
  ].join("\n");
}
let pages = 0;
for (const s of SCENES) {
  for (const dir of ["scenes", "scenes/pure"]) {
    const file = path.join(ROOT, dir, s.file);
    if (!fs.existsSync(file)) { console.warn("找不到檔案：" + dir + "/" + s.file); continue; }
    const html = fs.readFileSync(file, "utf8");
    if (!/<title>[^<]*<\/title>/.test(html)) { console.warn("沒有 <title>，略過：" + dir + "/" + s.file); continue; }
    // 函式型替換：避免標題或描述裡的 $ 被當成特殊符號
    const out = html.replace(BLOCK_RE, "").replace(/<title>[^<]*<\/title>/, () => `<title>${esc(titleOf(s))}</title>\n${seoBlock(s)}`);
    if (out !== html) fs.writeFileSync(file, out);
    pages++;
  }
}

/* ---------- 4. 首頁：作品清單與結構化資料 ---------- */
const indexFile = path.join(ROOT, "index.html");
const LIST_RE = /<!-- atlas-seo-list -->[\s\S]*?<!-- \/atlas-seo-list -->/;
let index = fs.readFileSync(indexFile, "utf8");
if (!LIST_RE.test(index)) throw new Error("index.html 裡找不到 <!-- atlas-seo-list --> 標記");
const list = [
  "<!-- atlas-seo-list -->",
  "<!-- 由 tools/build-seo.js 產生，請勿手改：沒開 JavaScript 的訪客與搜尋引擎看得到的作品清單 -->",
  jsonLd({
    "@context": "https://schema.org", "@type": "CollectionPage",
    name: SITE_NAME, alternateName: SITE.nameEn, url: ORIGIN + "/", inLanguage: "zh-Hant",
    license: "https://creativecommons.org/licenses/by/4.0/",
    mainEntity: {
      "@type": "ItemList", numberOfItems: SCENES.length,
      itemListElement: SCENES.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.title, url: pageUrl(s) })),
    },
  }),
  `<noscript><nav class="wrap" aria-label="全部作品清單"><h2>全部作品</h2><ul>`,
  ...SCENES.map((s) => `<li><a href="scenes/${slug(s)}">${esc(s.title)}</a>（${s.region ? esc(s.region) + "・" : ""}${esc(s.style)}）</li>`),
  `</ul></nav></noscript>`,
  "<!-- /atlas-seo-list -->",
].join("\n");
index = index.replace(LIST_RE, () => list);
fs.writeFileSync(indexFile, index);

console.log(`完成：sitemap.xml（${SCENES.length + 1} 個網址）、robots.txt、${pages} 個場景檔、index.html 作品清單`);

/* ---------- 5. 語意搜尋用的作品文字 ---------- */
require("./build-search.js");
