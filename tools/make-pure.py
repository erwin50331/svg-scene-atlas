#!/usr/bin/env python3
"""
產生「純插畫版」場景檔：只顯示 1600×600 動畫畫面，隱藏下方的控制列與說明文字。
用法：在網站根目錄執行  python3 tools/make-pure.py
會讀取 scenes/*.html，輸出到 scenes/pure/ （同檔名）。新增場景後重跑一次即可。
做法：在 </head> 前插入一段 CSS，不改動場景原本的程式；
場景仍會自動日夜循環，畫面上的點擊互動也都保留。
有時間軸的場景會再加一段「嵌入小橋」（?tz=、?hour=、postMessage），精選自動表演改成只在本站啟動。
"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "scenes"
OUT = SRC / "pure"
OUT.mkdir(exist_ok=True)

PURE_CSS = """<style id="pure-art">
/* =========================================================
   純插畫版：只顯示場景畫面，隱藏控制列與說明文字。
   想恢復完整版，刪掉這整段 <style id="pure-art"> 即可。
   ========================================================= */
html,body{height:100%;margin:0!important;overflow:hidden}
body{display:flex!important;align-items:center;justify-content:center;padding:0!important}
body>.wrap{width:100%!important;max-width:min(100vw,calc(100vh * 8 / 3))!important;
  margin:0!important;padding:0!important;gap:0!important;display:block!important}
body>.wrap>:not(.stage){display:none!important}
body>.wrap>.stage{width:100%!important;max-width:100%!important;margin:0!important;
  border:0!important;border-radius:0!important;box-shadow:none!important}
</style>
"""

# 嵌入小橋：讓外層網頁指定場景的時刻（只加在有時間軸 #timeRange 的場景）
BRIDGE = """<script id="atlas-bridge">
/* =========================================================
   嵌入小橋：別人把這個檔案放進 iframe 或 WebView 時，可以指定時刻。
   網址加 ?tz=Asia/Tokyo   跟著那個時區的現在時間，日夜同步
   網址加 ?hour=18.5       固定在某個時刻（0–24）
   外層網頁也可以傳 postMessage({ atlasHour: 18.5 }, "*")
   都沒加就照原本的方式自動日夜循環。
   ========================================================= */
(() => {
  const range = document.getElementById("timeRange"), auto = document.getElementById("btnAuto");
  if (!range) return;
  const setHour = h => {
    if (!(h >= 0 && h <= 24)) return;
    if (auto && auto.getAttribute("aria-pressed") === "true") auto.click();
    range.value = Math.round(h / 24 * 1000);
    range.dispatchEvent(new Event("input", { bubbles: true }));
    range.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const q = new URLSearchParams(location.search), tz = q.get("tz"), hour = q.get("hour");
  if (tz) {
    try {
      const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      const sync = () => { const [h, m] = f.format(new Date()).split(":").map(Number); setHour(h + m / 60); };
      sync(); setInterval(sync, 60000);
    } catch (e) { /* 時區名稱打錯就維持自動日夜循環 */ }
  } else if (hour) setHour(parseFloat(hour));
  addEventListener("message", e => { if (e.source === parent && e.data && typeof e.data.atlasHour === "number") setHour(e.data.atlasHour); });
  if (parent !== window) parent.postMessage({ atlasReady: true }, "*");
})();
</script>
"""

# 精選自動表演只給本站用（網址帶 ?picks）；別人嵌入時不會一直重播表演
PICKS_OLD = "!!document.getElementById('pure-art') && !top"
PICKS_NEW = PICKS_OLD + " && /[?&]picks\\b/.test(location.search)"

count = 0
for f in sorted(SRC.glob("*.html")):
    html = f.read_text(encoding="utf-8")
    html = re.sub(r'<style id="pure-art">.*?</style>\n?', "", html, flags=re.S)
    if "inPicks" in html:
        assert PICKS_OLD in html, f"{f.name}：inPicks 寫法不同，請檢查"
        html = html.replace(PICKS_OLD, PICKS_NEW)
    if 'id="timeRange"' in html:
        i = html.rfind("</body>")
        i = i if i >= 0 else html.rfind("</html>")
        i = i if i >= 0 else len(html)
        html = html[:i] + BRIDGE + html[i:]
    if "</head>" in html:
        html = html.replace("</head>", PURE_CSS + "</head>", 1)
    elif "</html>" in html:
        i = html.rfind("</html>")
        html = html[:i] + PURE_CSS + html[i:]
    else:
        html = html + "\n" + PURE_CSS
    (OUT / f.name).write_text(html, encoding="utf-8")
    count += 1
print(f"已產生 {count} 個純插畫版到 {OUT}")
