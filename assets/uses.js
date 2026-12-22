/* 「可以拿去做什麼？」專區：換用途時場景不重新載入，只有外面的裝置變形。
   要增減用途改 USE，要換場景改 SC（場景需有 #timeRange 時間軸）。 */
(()=>{
const $=i=>document.getElementById(i), SITE='https://svg-scene-atlas.pages.dev/',box=$('uses');
/* 場景：dusk／night 是各自好看的黃昏與夜晚時刻 */
const SC=[
 {n:73,s:'東京隅田川',city:'東京',tz:'Asia/Tokyo',f:'SC-73-tokyo-sumida-fireworks-papercut',dusk:18.6,night:21,web:['隅田川畔，留一扇看煙火的窗','走路就到淺草，晚上從房間看晴空塔亮燈。'],plan:[['09:30','淺草寺'],['14:00','隅田川步道'],['17:30','東京晴空塔']],q:'隅田川的煙火從哪裡看？'},
 {n:84,s:'卡帕多奇亞',city:'卡帕多奇亞',tz:'Europe/Istanbul',f:'SC-84-cappadocia-balloons-watercolor',dusk:18.3,night:21.5,web:['睡在岩洞裡，醒來滿天氣球','日出前半小時，屋頂露臺會先備好熱茶。'],plan:[['05:30','熱氣球日出'],['11:00','格雷梅露天博物館'],['17:00','玫瑰谷健行']],q:'仙人煙囪是怎麼長出來的？'},
 {n:141,s:'巴特婁之家',city:'巴塞隆納',tz:'Europe/Madrid',f:'SC-141-barcelona-casa-batllo-sant-jordi-roses-stainedglass',dusk:20.2,night:22.5,web:['住進高第的街區','出門就是格拉西亞大道，轉角有麵包店。'],plan:[['10:00','巴特婁之家'],['13:00','格拉西亞大道'],['16:30','聖家堂']],q:'高第為什麼不愛直線？'},
 {n:130,s:'蒂卡波湖',city:'蒂卡波湖',tz:'Pacific/Auckland',f:'SC-130-tekapo-lupins-good-shepherd-embroidery',dusk:21,night:23.6,web:['湖邊的房間，窗外是魯冰花','白天看湖，晚上關燈看星星。'],plan:[['09:00','好牧羊人教堂'],['11:00','湖邊魯冰花'],['22:30','約翰山觀星']],q:'湖水為什麼是藍綠色？'},
 {n:40,s:'阿里山小火車',city:'阿里山',tz:'Asia/Taipei',f:'SC-40-alishan-forest-railway-cgi',dusk:18,night:20.5,web:['搭小火車，回到森林裡住一晚','離車站走路五分鐘，早上被鳥叫醒。'],plan:[['04:30','祝山看日出'],['10:00','巨木群棧道'],['14:00','森林小火車']],q:'火車怎麼爬上兩千公尺？'},
 {n:32,s:'塞倫蓋提',city:'塞倫蓋提',tz:'Africa/Dar_es_Salaam',f:'SC-32-serengeti-safari-poster',dusk:18.3,night:21,web:['帳篷外面，就是大遷徙','清晨和黃昏各出發一趟，嚮導同行。'],plan:[['06:00','清晨獵遊'],['11:30','馬拉河渡河點'],['17:30','草原夕陽']],q:'牛羚為什麼每年都要過河？'}];
const fmt=(tz,o)=>new Intl.DateTimeFormat('zh-TW',{timeZone:tz,...o}).format(new Date());
const hm=tz=>fmt(tz,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const hourOf=tz=>{const[a,b]=hm(tz).split(':').map(Number);return a+b/60};
const today=tz=>fmt(tz,{month:'long',day:'numeric',weekday:'long'});
/* 邀請卡的日期：下一個 5 月 1 日 */
const ev=(()=>{const t=new Date();let y=t.getFullYear();if(t>=new Date(y,4,1))y++;const d=new Date(y,4,1);
  return{txt:`${y} 年 5 月 1 日 ${new Intl.DateTimeFormat('zh-TW',{weekday:'long'}).format(d)}`,left:Math.round((d-new Date(t.getFullYear(),t.getMonth(),t.getDate()))/864e5)}})();
const embed=(s,st)=>`<iframe src="${SITE}scenes/pure/${s.f}.html?tz=${s.tz}"
  style="${st}"
  title="${s.s}"></iframe>
<small>場景出自 <a href="${SITE}">SVG 動畫圖鑑</a></small>`;
/* 用途：ov 是疊在裝置上的內容，code 或 steps 二選一 */
const USE=[
 {k:'app',t:'旅遊 app',h:'行程頁的封面，跟著目的地天亮天黑',p:'把場景放進 app 的網頁元件（WebView），當作每個目的地的封面。出發前打開 app，就知道那邊現在是白天還是晚上。',f:['HTML 純插畫版'],
  ov:s=>`<div class="shade"></div><div class="st"><span class="now"></span><span>100%</span></div><div class="ttl"><b>${s.city}</b><span>當地 <span class="loc"></span></span></div><div class="plan"><h4>第 2 天</h4><ul>${s.plan.map(x=>`<li><time>${x[0]}</time>${x[1]}</li>`).join('')}</ul></div>`,
  code:s=>`// React Native，先安裝 react-native-webview
<WebView
  source={{ uri: "${SITE}scenes/pure/${s.f}.html?tz=${s.tz}" }}
  style={{ width: "100%", aspectRatio: 8 / 3 }}
/>
// 在「關於」頁標註：場景出自「SVG 動畫圖鑑」＋網址`},
 {k:'web',t:'網站首屏',h:'民宿、餐廳或個人網站的第一眼',p:'貼上一段程式碼就有會動、可以點的主視覺，標題和按鈕照樣疊在上面。每組就是一個檔案，大多不到 200 KB。',f:['HTML 純插畫版'],
  ov:s=>`<div class="bar"><i></i><i></i><i></i><span>你的網站</span></div><div class="shade"></div><div class="copy"><b>${s.web[0]}</b><p>${s.web[1]}</p><span>查看空房</span></div>`,
  code:s=>embed(s,'width:100%;aspect-ratio:8/3;border:0')},
 {k:'card',t:'邀請卡',h:'傳一個連結，打開是會動的卡片',p:'婚禮、揪團、生日都可以。做成一頁網頁，把連結傳到群組。Email 不能播放互動動畫，信裡請改放 GIF。',f:['HTML 純插畫版','GIF'],
  ov:s=>`<div class="txt"><b>我們去${s.city}吧</b><p>${ev.txt}出發</p><strong>${ev.left}<small>天後</small></strong></div>`,
  code:s=>embed(s,'width:100%;aspect-ratio:8/3;border:0')},
 {k:'tv',t:'大廳螢幕',h:'民宿大廳、店面、展場的循環畫面',p:'MP4 可以無縫循環，插上隨身碟就能播。想要日夜變化和點擊互動，就用瀏覽器全螢幕開 HTML。',f:['MP4','HTML 完整版'],
  ov:s=>`<div class="info"><div><b>歡迎入住</b><p>早餐 07:00 到 10:00，在二樓</p></div><time class="loc"></time></div>`,
  steps:['在作品上按「下載」，格式選 MP4。','放進隨身碟，或加到電子看板的播放清單。','把播放模式設成循環。','在畫面角落或旁邊的小牌子標註「SVG 動畫圖鑑」。']},
 {k:'desk',t:'動態桌布',h:'工作的時候，旁邊有一個地方在過日子',p:'下載 HTML，用支援網頁的動態桌布軟體打開就行。Windows 可以用 Lively Wallpaper，Mac 可以用 Plash。',f:['HTML 純插畫版'],
  ov:s=>`<div class="clk"><time class="loc"></time><span class="day"></span></div><div class="dock">${['#f4f1ea','#3446c9','#e9a532','#2f9e6e','#d8382a','#8a5cc7'].map(c=>`<i style="--c:${c}"></i>`).join('')}</div>`,
  steps:['在作品上按「下載」，選 HTML 純插畫版。','不想要聲音，就把「點擊音效」和「背景配樂」取消勾選。','打開桌布軟體，把下載的 HTML 檔加進去。']},
 {k:'deck',t:'簡報與課堂',h:'開場第一頁就讓大家抬頭',p:'地理課、旅遊分享會、提案封面都合適。上課時直接開完整版，讓學生自己點畫面裡的東西。',f:['GIF','MP4','HTML 完整版'],
  ov:s=>`<div class="txt"><div><b>${s.q}</b><p>${s.city}，第一堂</p></div><span>1</span></div>`,
  steps:['在作品上按「下載」，格式選 GIF 或 MP4。','拖進 PowerPoint、Keynote 或 Google 簡報。','在最後一頁標註「場景出自 SVG 動畫圖鑑」和網址。']}];
const TM=[['local','當地時間'],['day','白天'],['dusk','黃昏'],['night','夜晚']];
let u=0,s=SC[0],tm='local';
const fr=$('u-fr'),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const hour=()=>tm==='local'?hourOf(s.tz):tm==='day'?11:s[tm];
const send=()=>fr.contentWindow&&fr.contentWindow.postMessage({atlasHour:hour()},'*');
const press=(box,i)=>[...box.children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
function clock(){
  const h=hour(),t=tm==='local'?hm(s.tz):String(Math.floor(h)).padStart(2,'0')+':'+String(Math.round(h%1*60)).padStart(2,'0');
  box.querySelectorAll('.loc').forEach(e=>e.textContent=t);
  box.querySelectorAll('.now').forEach(e=>e.textContent=hm());
  box.querySelectorAll('.day').forEach(e=>e.textContent=today(s.tz));
  $('u-tzLab').textContent=`${s.city}現在是 ${hm(s.tz)}`;
}
function info(){
  const U=USE[u];
  $('u-ov').innerHTML=U.ov(s);$('u-hT').textContent=U.h;$('u-hP').textContent=U.p;
  $('u-hF').innerHTML='適合下載 '+U.f.map(x=>`<b>${x}</b>`).join(' ');
  $('u-hC').innerHTML=U.steps?`<ol class="u-steps">${U.steps.map(x=>`<li>${x}</li>`).join('')}</ol>`:'<pre tabindex="0"></pre><button class="btn primary" id="u-cp" type="button">複製程式碼</button>';
  if(!U.steps)$('u-hC').firstChild.textContent=U.code(s);
  clock();
}
/* 捲到附近才載入場景，捲遠了就卸下，不佔效能 */
let near=false;
function load(){fr.classList.remove('on');if(near)fr.src=`scenes/pure/${s.f}.html`;else fr.removeAttribute('src')}
/* 換用途：場景不重新載入，只有外面的裝置變形 */
function use(i,first){
  const d=$('u-dev'),a=d.getBoundingClientRect();u=i;$('u-stage').className='u-stage u-'+USE[i].k;
  [...$('u-tabs').children].forEach((b,j)=>{b.setAttribute('aria-selected',i===j);b.tabIndex=i===j?0:-1});
  info();
  if(first||still)return;
  const b=d.getBoundingClientRect();
  d.animate([{transform:`translate(${a.left+a.width/2-b.left-b.width/2}px,${a.top+a.height/2-b.top-b.height/2}px) scale(${a.width/b.width},${a.height/b.height})`},{transform:'none'}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'});
  $('u-ov').animate([{opacity:0},{opacity:0,offset:.45},{opacity:1}],{duration:620});
}
function scene(i){
  s=SC[i];press($('u-scn'),i);const th=`url(thumbs/sc-${s.n}-day.jpg)`;
  $('u-back').style.backgroundImage=$('u-view').style.backgroundImage=th;
  fr.title=s.s;load();info();
}
$('u-tabs').innerHTML=USE.map(x=>`<button type="button" role="tab" id="u-t-${x.k}" aria-controls="u-stage">${x.t}</button>`).join('');
$('u-scn').innerHTML=SC.map(x=>`<button type="button"><img src="thumbs/sc-${x.n}-day.jpg" alt="">${x.s}</button>`).join('');
$('u-seg').innerHTML=TM.map(x=>`<button type="button">${x[1]}</button>`).join('');
const on=(id,f)=>$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(b)f([...$(id).children].indexOf(b),b)});
on('u-tabs',(i,b)=>{use(i);const t=$('u-tabs');t.scrollTo({left:b.offsetLeft-(t.clientWidth-b.offsetWidth)/2,behavior:still?'auto':'smooth'});if(window.atlasTrack)atlasTrack('uses',USE[i].k)});
$('u-tabs').addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();use((u+d+USE.length)%USE.length);$('u-tabs').children[u].focus()});
on('u-scn',i=>scene(i));
on('u-seg',i=>{tm=TM[i][0];press($('u-seg'),i);send();clock()});
$('u-hC').addEventListener('click',async e=>{if(e.target.id!=='u-cp')return;
  try{await navigator.clipboard.writeText(USE[u].code(s));e.target.textContent='已複製'}
  catch{getSelection().selectAllChildren($('u-hC').firstChild);e.target.textContent='已選取，請按 Ctrl＋C'}});
addEventListener('message',e=>{if(e.source===fr.contentWindow&&e.data&&e.data.atlasReady){send();setTimeout(()=>fr.classList.add('on'),250)}});
fr.addEventListener('load',()=>fr.getAttribute('src')&&setTimeout(()=>{send();fr.classList.add('on')},300));
setInterval(()=>{if(!near)return;clock();if(tm==='local')send()},30000);
if('IntersectionObserver'in window)new IntersectionObserver(en=>{const v=en[en.length-1].isIntersecting;if(v!==near){near=v;load();clock()}},{rootMargin:'500px'}).observe($('u-stage'));else near=true;
press($('u-seg'),0);use(0,true);scene(0);
})();
