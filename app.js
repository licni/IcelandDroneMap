'use strict';
const $=s=>document.querySelector(s), A=s=>[...document.querySelectorAll(s)];
const paths={
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
 route:'M6 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm12 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 5.5H16a3.3 3.3 0 1 1 0 6.6H8a3.2 3.2 0 1 0 0 6.4h7.5',
 star:'M12 2l3 6.4 7 1-5.1 5 .9 7-5.8-3.5-6.2 3.5 1.1-7-5-5 7-1z',
 cloud:'M6 19a4.5 4.5 0 0 1-.6-9A7 7 0 0 1 19 11a4 4 0 0 1-1 8z',
 book:'M12 6Q8 2 2 4v15q5-2 10 1 5-3 10-1V4q-6-2-10 2v14',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 gps:'M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16m0 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4M12 1v3m0 16v3M1 12h3m16 0h3',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 fit:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M12 9a3 3 0 1 1 0 6 3 3 0 1 1 0-6',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',next:'M5 12h14m-6-6 6 6-6 6'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
A('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const anchor=(url,label)=>'<a rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+esc(label)+' ↗</a>';
const link=(k,label)=>anchor(links[k],label);
const btn=(act,text,cls='',id='')=>'<button data-act="'+act+'" data-id="'+esc(id)+'" class="'+cls+'">'+text+'</button>';
const line=(k,v)=>'<div class="line"><span>'+k+'</span><b>'+v+'</b></div>';
const row=(a,name,sub='',id='',lead='')=>btn(a,lead+'<span>'+esc(name)+'<small>'+esc(sub)+'</small></span>','list',id);
function notice(t,title,content){const [c,b,f]=colors[t];return '<div class="notice" style="--c:'+c+';--bg:'+b+';--fg:'+f+'"><strong>'+esc(title)+'</strong>'+content+'</div>'}
let toastID;function toast(s){clearTimeout(toastID);$('#toast').hidden=false;$('#toast').textContent=s;toastID=setTimeout(()=>$('#toast').hidden=true,3800)}
const modal=$('#modal');function dialog(title,html){$('#title').textContent=title;$('#body').innerHTML=html;if(!modal.open)modal.showModal();modal.scrollTop=0}
$('#close').onclick=()=>modal.close();
const prefix='icemap-v1-',read=(k,def)=>{try{return JSON.parse(localStorage.getItem(prefix+k))??def}catch{return def}};
function save(k,v){try{localStorage.setItem(prefix+k,JSON.stringify(v));return true}catch{toast('手機儲存空間不足，變更無法保存');return false}}
let plane=read('plane',0),places={},trip=read('trip',null),stars=read('stars',[]),radius=read('radius',200),day=1;
let point=null,fix=null,watch=null,sim='',tab='home',pickedDay=null,ready=false,loading=false,lastSync=0,networkError=false;
let datasets={},zones=[],hidden=new Set(),baseMode=read('base',0),tile,tilesFailed=false,baseGeo;
const dayTime=()=>sim?new Date(sim+'Z'):new Date(), stamp=d=>d.toISOString().slice(0,16), when=()=>timeText(stamp(dayTime()));
const dist=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(1)+' km';
const coord=(p=point)=>p.lat.toFixed(5)+', '+p.lng.toFixed(5);
const inIceland=(y,x)=>y>=62.5&&y<=68&&x>=-26.5&&x<=-11;
const utcDate=d=>new Date(Date.parse(trip.start+'T12:00Z')+(d-1)*864e5).toISOString().slice(0,10);
const map=L.map('map',{zoomControl:false,preferCanvas:true,minZoom:2,maxZoom:19,zoomSnap:.25,attributionControl:true,worldCopyJump:true});
map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
const base=L.layerGroup().addTo(map),labels=L.layerGroup().addTo(map),markers=L.layerGroup().addTo(map),focus=L.layerGroup().addTo(map);
const zoneGroups={},drawn=new Map();
for(const key of ['park','air','temp'])zoneGroups[key]=L.layerGroup().addTo(map);
map.createPane('back').style.zIndex=150;
map.createPane('range').style.zIndex=450;
const grey=L.canvas({pane:'back',padding:.25}).addTo(map);
const tiles=[
 ['街道','https://tile.openstreetmap.org/{z}/{x}/{y}.png','© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',19],
 ['衛星','https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}','Esri World Imagery · Maxar, Earthstar Geographics, GIS User Community',17],
 ['地形','https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png','© OSM, SRTM · <a href="https://opentopomap.org/about">OpenTopoMap CC BY-SA</a>',17],
 ['離線簡圖']
];
function background(){
 if(tile){map.removeLayer(tile);tile=null}
 tilesFailed=false;labels.clearLayers();
 const [name,url,attribution,maxNativeZoom]=tiles[baseMode];
 if(navigator.onLine&&url){
  const t=tile=L.tileLayer(url,{attribution,maxNativeZoom,maxZoom:19,keepBuffer:2}).addTo(map);
  let failed=0;
  t.on('tileerror',()=>{if(tile===t&&++failed>=3){tilesFailed=true;banner()}});
  t.on('tileload',()=>{if(tile===t&&tilesFailed){failed=0;tilesFailed=false;banner()}});
 }else{
  for(const [n,y,x] of [['Reykjavík',64.14,-21.94],['Akureyri',65.68,-18.09],['Ísafjörður',66.07,-23.13],['Egilsstaðir',65.27,-14.4],['Vík',63.42,-19],['Höfn',64.25,-15.21],['Borgarnes',64.54,-21.92],['Húsavík',66.04,-17.34]]){
   L.tooltip({permanent:true,direction:'center',className:'town',interactive:false}).setContent(n).setLatLng([y,x]).addTo(labels);
  }
 }
 banner()
}
function overview(){map.fitBounds([[63.26,-24.7],[66.65,-13.35]],{paddingTopLeft:[20,58],paddingBottomRight:[30,55],animate:false})}
overview();background();
new ResizeObserver(()=>{map.invalidateSize({pan:true,animate:false});if(!point&&tab==='home')overview()}).observe($('#atlas'));
const aside=$('aside'),panel=$('#panel');
function big(b){aside.classList.toggle('big',b);$('#grip').setAttribute('aria-expanded',String(b))}
let touchY;$('#grip').onclick=()=>big(!aside.classList.contains('big'));
$('#grip').onpointerdown=e=>{touchY=e.clientY; e.target.setPointerCapture(e.pointerId)};
$('#grip').onpointerup=e=>{if(Math.abs(e.clientY-touchY)>12){big(e.clientY<touchY);e.target.onclick=null;setTimeout(()=>e.target.onclick=()=>big(!aside.classList.contains('big')),300)}};
function banner(){
 const a=[];
 if(!navigator.onLine)a.push('離線 · 使用已儲存圖資');
 else if(tilesFailed)a.push('部分圖磚未載入，請切換底圖');
 if(sim)a.push('模擬 '+sim.slice(5).replace('T',' '));
 if(hidden.size)a.push('部分圖層隱藏，仍參與判斷');
 $('#banner').hidden=!a.length;$('#banner').textContent=a.join(' ｜ ');
}
function style(r,key){
 return {color:colors[r.type][0],weight:key==='temp'?3:key==='park'?1.4:2,opacity:.9,fillOpacity:key==='park'?.13:.28,dashArray:key==='temp'?'8 4':r.type==='avoid'?'5 4':null,interactive:false,smoothFactor:.4};
}
function drawZones(){
 const dt=dayTime();
 for(const group of Object.values(zoneGroups))group.clearLayers();
 drawn.clear();
 // Paint more restrictive polygons on top even when WFS order changes.
 const ranks={general:0,avoid:1,ban:2};
 const sorted=zones.map(z=>[z,rule(z,dt)]).filter(([,r])=>r).sort((a,b)=>ranks[a[1].type]-ranks[b[1].type]);
 for(const [z,r] of sorted){
  if(!r||hidden.has(z.kind))continue;
  const layer=L.geoJSON(z.geo,{...style(r,z.kind)}).addTo(zoneGroups[z.kind]);
  drawn.set(z,layer);
 }
 banner()
}
function pin(y,x,label,cls=''){
 let size=cls==='focus'?25:27;
 return L.marker([y,x],{title:label,icon:L.divIcon({html:cls==='focus'?'':esc(label),className:'pin '+cls,iconSize:[size,size],iconAnchor:cls==='focus'?[12,28]:[13,13]})});
}
function drawMarkers(){
 markers.clearLayers();focus.clearLayers();
 stars.forEach((s,i)=>pin(s.lat,s.lng,'★','fav').on('click',()=>takeStar(i)).addTo(markers));
 if(trip&&pickedDay)stops(pickedDay).forEach((s,i)=>{let [n,y,x]=places[s[2]];if(point&&point.lat===y&&point.lng===x)return;pin(y,x,String(i+1)).bindTooltip(esc(n)).on('click',()=>stopAt(i)).addTo(markers)});
 if(!point)return;
 let p=[point.lat,point.lng];
 if(point.err)L.circle(p,{pane:'range',interactive:false,radius:point.err,color:'#3283f5',weight:1,fillOpacity:.18}).addTo(focus);
 if(radius)L.circle(p,{pane:'range',radius,interactive:false,color:'#006e6b',fillOpacity:.06,weight:2,dashArray:'6 5'}).addTo(focus);
 pin(...p,'','focus').setZIndexOffset(1200).on('click',()=>openTab('home',true)).addTo(focus);
}
function choose(y,x,name='地圖選點',zoom=15,err=0){
 if(!Number.isFinite(y)||!Number.isFinite(x)||Math.abs(y)>85||Math.abs(x)>180)return toast('請輸入有效的緯度、經度');
 if(!err)unwatch();$('#toast').hidden=true;
 point={lat:y,lng:x,name,err};
 clearSearch();openTab('home',false);drawMarkers();
 map.setView([y,x],zoom,{animate:false});
}
map.on('click',e=>{if(!$('#results').hidden){clearSearch();return}choose(e.latlng.lat,e.latlng.wrap().lng,'地圖選點',map.getZoom())});
$('#fit').onclick=()=>{unwatch();point=null;pickedDay=null;clearSearch();openTab('home',false);drawMarkers();overview()};
$('#plus').onclick=()=>map.zoomIn();$('#minus').onclick=()=>map.zoomOut();
function unwatch(){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;$('#gps').classList.remove('on')}
$('#gps').onclick=()=>{
 if(watch!==null){unwatch();toast('已停止跟隨，保留最後定位點');if(point)point.name='上次定位';render();return}
 if(!navigator.geolocation)return toast('此瀏覽器無法定位，請用 Safari 和 HTTPS 開啟');
 sim='';drawZones();toast('正在取得 GPS 位置…');$('#gps').classList.add('on');
 let first=true;
 watch=navigator.geolocation.watchPosition(p=>{
  const {latitude:y,longitude:x,accuracy:e}=p.coords;
  const zoom=first?15:map.getZoom();if(first)$('#toast').hidden=true;
  if(first){choose(y,x,'我的位置',zoom,Math.max(1,e));first=false}
  else{point={lat:y,lng:x,name:'我的位置',err:Math.max(1,e)};map.panTo([y,x],{animate:false});drawMarkers();if(tab==='home')render()}
 },e=>{unwatch();toast(e.code===1?'請在手機設定允許位置，或改用點圖查詢':'定位暫時失敗，請到戶外重試或貼上座標')},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
};
function syncLabel(){
 const ok=Object.keys(feeds).every(k=>datasets[k]?.stored);
 const cur=ok&&Date.now()-Date.parse(datasets.temp.date)<1800000&&!networkError;
 $('#sync span').textContent=!navigator.onLine?'離線':loading?'更新中':cur?'已同步':ok?'有快取':'查圖資';
 $('#sync').classList.toggle('good',!!(navigator.onLine&&cur&&!loading));
}
const dbKey=k=>new URL('data-'+k+'-v1',location.href).href;
async function jsonFetch(url,timeout=30000){
 let c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);
 try{let r=await fetch(url,{signal:c.signal,cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(timer)}
}
async function loadSet(k,live){
 let cache;try{cache=await caches.open('iceland-drone-data-v1')}catch{}
 const res=live?await jsonFetch(feeds[k][1],60000):await (await cache.match(dbKey(k))).json();
 const rows=parseFeed(k,res),date=res.timeStamp;
 if(live&&datasets[k]&&Date.parse(date)<Date.parse(datasets[k].date))throw Error('時間戳較舊');
 if(live&&datasets[k]&&k!=='temp'&&rows.length<datasets[k].rows.length*.85)throw Error('圖資筆數驟減');
 let stored=!live;
 if(live&&cache)try{await cache.put(dbKey(k),new Response(JSON.stringify(res),{headers:{'Content-Type':'application/json'}}));stored=true}catch{}
 datasets[k]={rows,date,stored};
}
function combine(){
 zones=[...(datasets.park?.rows||[]),...localZones(),...(datasets.air?.rows||[]),...(datasets.temp?.rows||[])];
 drawZones();syncLabel();if(['home','info','trip'].includes(tab))render();
}
async function sync(manual=false){
 if(loading)return;
 if(!navigator.onLine){syncLabel();if(manual)toast('目前離線，連線後再試');return}
 loading=true;lastSync=Date.now();syncLabel();
 let keys=Object.keys(feeds).filter(k=>manual||!datasets[k]||Date.now()-Date.parse(datasets[k].date)>(k==='temp'?600000:86400000));
 const r=await Promise.allSettled(keys.map(k=>loadSet(k,true)));
 keys.forEach((k,i)=>{if(r[i].status==='rejected')console.warn(k,r[i].reason)});
 networkError=r.some(x=>x.status==='rejected');loading=false;combine();
 if(manual||networkError)toast(networkError?'部分圖資更新失敗，使用上次成功資料':'已更新官方圖資');
}
async function start(){
 const [bg,pl]=await Promise.all(['base.json','places.json'].map(async p=>(await fetch(p)).json()));
 baseGeo=bg;places=pl;
 L.geoJSON({type:'MultiPolygon',coordinates:bg[0]},{renderer:grey,interactive:false,fillColor:'#f1f1e7',fillOpacity:1,color:'#90adaf',weight:1}).addTo(base);
 L.geoJSON({type:'MultiLineString',coordinates:bg[1]},{renderer:grey,interactive:false,color:'#cfaf81',weight:1.5}).addTo(base);
 if(trip&&!validTrip(trip))trip=null;
 drawMarkers();render();
 await Promise.allSettled(Object.keys(feeds).map(k=>loadSet(k,false)));combine();await sync();
}
addEventListener('offline',()=>{background();syncLabel();render()});
addEventListener('online',()=>{background();sync(true)});
function clearSearch(){$('#q').value='';$('#q').blur();$('#clear').hidden=$('#results').hidden=true}
$('#clear').onclick=clearSearch;
const norm=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ð','d').replaceAll('þ','th').replaceAll('æ','ae').replace(/\s/g,'');
let hits=[];
function search(){
 const q=$('#q').value.trim(),s=norm(q),nums=q.split(/[,，\s]+/).map(Number);
 $('#clear').hidden=$('#results').hidden=!q;if(!q)return;
 hits=[];
 if(nums.length===2&&nums.every(Number.isFinite)&&Math.abs(nums[0])<=85&&Math.abs(nums[1])<=180)hits.push(['指定座標',...nums]);
 for(const v of Object.values(places))if(norm(v[0]).includes(s))hits.push(v);
 for(const z of zones)if(norm(z.name).includes(s))hits.push([z.name,(z.y1+z.y2)/2,(z.x1+z.x2)/2,z]);
 $('#results').innerHTML=hits.slice(0,30).map(([n,y,x,z],i)=>row('hit',n,z?'區內代表點 · 查看適用規定':y.toFixed(5)+', '+x.toFixed(5),i)).join('')||'<div class="box">找不到地點。請試冰島文、中文或緯度, 經度。</div>';
}
function hit(i){const [n,y,x,z]=hits[i];choose(...(z?zonePoint(z):[y,x]),n+(z?' · 區內代表點':''));if(z)map.fitBounds([[z.y1,z.x1],[z.y2,z.x2]],{padding:[55,65],maxZoom:16,animate:false})}
$('#q').oninput=search;$('#search').onsubmit=e=>{e.preventDefault();search();if(hits.length)hit(0)};
const heading=(title,s='ICELAND  /  UAS')=>'<div class="eyebrow">'+esc(s)+'</div><h2>'+esc(title)+'</h2>';
const flightButtons=()=>'<div class="actions">'+btn('clock',sim?'修改模擬時間':'日期與時間')+btn('radius','半徑 '+dist(radius))+'</div>';
const readyAll=()=>Object.keys(feeds).every(k=>datasets[k]);
const dataWarn=()=>!readyAll()?'缺少官方圖層，請勿起飛':!navigator.onLine||networkError?'快取資料僅供規劃，不含最新臨時限制':Date.now()-Date.parse(datasets.temp.date)>1800000?'臨時圖資超過 30 分鐘，僅供規劃':sim?'模擬結果不含尚未發布的公告':'獨立 NOTAM、私地權限和現場告示不在圖層內';
function verdict(all,err=0){
 const inside=all.filter(a=>a.inside);
 for(const type of ['ban','avoid']){
  const hit=inside.find(a=>a.type===type);
  if(hit)return {type,title:hit.z.kind==='temp'?'臨時禁飛':colors[type][3],why:hit.why};
  const edge=all.filter(a=>a.type===type).sort((a,b)=>a.d-b.d)[0];
  if(edge){
   const gps=err>0&&edge.d<=err,zone=type==='ban'?'禁飛區':'建議避飛區';
   return {type,title:gps?'定位誤差涵蓋'+zone+'，勿起飛':'飛行範圍碰到'+zone,
    why:'距 '+edge.z.name+' 約 '+dist(edge.d)+'。'+(gps?'遠離邊界再定位。':'請縮小範圍或調整航線。')+edge.why};
  }
 }
 if(!readyAll())return {type:'avoid',title:'圖資不全，勿起飛',why:'缺少'+Object.keys(feeds).filter(k=>!datasets[k]).map(k=>feeds[k][0]).join('、')+'。'};
 const top=inside[0];
 const type=top?'general':'clear';
 const planning=sim||!navigator.onLine||networkError||Date.now()-Date.parse(datasets.temp.date)>1800000;
 const title=top&&(planning||plane)?'可規劃空拍 · 適用一般規則':colors[type][3],why=top?.why||'選點未落入已載入的管制區。';
 return {type,title,why};
}
function ruleLinks(x){
 const p=x.z.kind==='park'&&parkSources[x.z.id];
 const valid=p&&p[0]===x.z.name;
 return (valid&&p[2]?anchor(p[2],'當地規定'):'')+
  (valid&&p[1]!==links[x.ref]&&x.z.id!==44?anchor(p[1],'保護區資料'):'')+link(x.ref,x.label);
}
function summary(){
 if(!point)return '<div class="row"><div>'+heading('選擇預計飛行的位置','冰島時間  /  '+when())+'</div>'+btn('gps',icon('gps')+' 定位','primary')+'</div>'+
 '<p class="muted">已按休閒空拍、無特別授權判讀。選點即顯示當地時段和限制。查詢半徑 '+dist(radius)+'。</p>'+
 '<div class="actions">'+btn('trip',icon('route')+' '+(trip?'開啟行程':'匯入行程'))+btn('clock','時間模擬')+btn('radius','飛行半徑')+'</div>'+
 '<h3>快速查詢</h3>'+['Gullfoss','Jökulsárlón','Dettifoss','Þingvellir'].filter(k=>places[k]).map(k=>row('place',places[k][0],'',k)).join('')+
 '<h3>離線準備</h3>'+statusBox()+planeNote();
 const {name,lat,lng,err}=point, valid=inIceland(lat,lng);
 const {all,closest,near}=valid?assess(zones,lat,lng,radius,err,dayTime()):{all:[]};
 const distinct=items=>items.filter((a,i)=>!items.slice(0,i).some(b=>b.z.name===a.z.name&&b.type===a.type&&b.why===a.why));
 const center=distinct(all.filter(x=>x.inside)),around=distinct(all.filter(x=>!x.inside));
 const fav=stars.some(s=>coord(s)===coord());
 const result=valid?verdict(all,err):{type:'avoid',title:'超出冰島查詢範圍',why:'目前只提供冰島地區資料。'};
 const edge=near?'最近邊界約 '+dist(closest)+' · '+esc(near.name):'';
 const item=x=>{
  const air=x.z.kind==='air',title=x.z.kind==='temp'?'臨時禁飛':x.type==='general'?'園區一般規則':colors[x.type][3];
  const desc=esc(x.why)+(x.z.auth?'<p class="muted">管理單位 · '+esc(x.z.auth)+'</p>':'')+'<div class="actions">'+ruleLinks(x)+'</div>';
  return notice(x.type,(x.inside?'':dist(x.d)+' · ')+x.z.name+' ｜ '+title,air?
   '交通局限飛區'+(x.z.id?' · '+esc(x.z.id):'')+'<details><summary>查看規定與來源</summary>'+desc+'</details>':desc);
 };
 const nav='https://www.google.com/maps/dir/?api=1&destination='+lat+','+lng;
 const plan=valid&&['general','clear'].includes(result.type);
 const limits=plane?'A3 須遠離無關人員，與住宅、商業、工業和休閒區至少相距 150 m。':'FPV 須有身旁目視觀察員，不刻意飛越無關人員。';
 const caution=plan?'<br><b>'+limits+'距地表原則上不超過 120 m。現場禁飛、無起降權或有人群聚集時勿飛。</b>':'';
 return '<div class="row"><div>'+heading(name,(sim?'模擬':'冰島')+'  /  '+when())+'</div>'+btn('save',fav?'★ 已收藏':'☆ 收藏','chip')+'</div>'+
 notice(result.type,result.title,esc(result.why)+caution+(valid?'<p class="muted">'+esc(dataWarn())+'</p>':''))+
 '<div class="muted num">'+coord()+(err?'　GPS ±'+dist(err):'')+'</div>'+
 '<p class="muted">'+edge+'</p>'+flightButtons()+
 (center.length?'<h3>選點所在區域</h3>'+center.map(item).join(''):'')+
 (around.length?'<h3>半徑內及定位誤差範圍</h3>'+around.map(item).join(''):'')+
 '<div class="actions">'+btn('met',icon('cloud')+' 天氣')+anchor(nav,'導航')+btn('copy','複製座標')+'</div>'+
 planeNote()+'<div class="actions">'+link('map','官方地圖')+link('notam','查 NOTAM')+'</div>'+
 '<p class="muted">景點標記是概略位置。導航前請先選合法停車點。距離為平面估算，邊界附近應留足空間。</p>';
}
function planeNote(){
 return '<div class="box"><b>'+ (plane?'Mavic 2 · 舊機 A3 條件':'Avata 2 · C1 / A1 條件')+'</b><p>'+
 (plane?'無級別標示且符合 2024 年前已投放歐盟市場的舊機條件，才按此 A3 情境規劃。避開無關人員，與住宅、商業、工業、休閒區保持至少 150 m。圖層未涵蓋所有 A3 條件。':'限具 C1 標誌及合規文件的機身。使用 FPV 眼鏡時，須有觀察員在身旁持續目視飛機及空域，能立即溝通。不得刻意飛越無關人員。')+
 '</p><p class="muted">機型切換提供操作條件。未符合上述資格及間距不得依此方案飛行。</p>'+link(plane?'old':'fpv',plane?'舊機規定':'FPV 規定')+'</div>';
}
function statusBox(){
 const ok=ready&&Object.keys(feeds).every(k=>datasets[k]?.stored);
 return '<div class="box"><strong class="'+(ok?'ok':'danger')+'">'+(ok?'已儲存網站與三組圖資':loading?'官方圖資下載中…':'離線資料尚未備妥')+'</strong>'+
 Object.entries(feeds).map(([k,[name]])=>{let d=datasets[k];return line(name,d?d.rows.length+' 筆'+(d.stored?'':' · 未快取')+'<br><small>'+timeText(d.date)+'</small>':'尚未取得')}).join('')+
 '<p class="muted">來源時間 UTC。'+esc(dataWarn())+'。'+(ready?'':'網站快取尚未完成。')+'</p></div>'+
 '<div class="actions">'+btn('refresh',loading?'更新中…':'更新圖資','primary')+link('notam','查 NOTAM')+'</div>';
}
function info(){return heading('遊客飛行規則','一般遊客  /  無特別授權')+
 '<div class="box">交通局常設區及生效中的臨時限飛區一律標紅，臨時區以虛線框出。即使園方另有開放時段，仍建議一般遊客避開。紅色為一般遊客禁飛判斷。橘色建議避飛。綠色代表依一般規則可飛，限具飛行資格、有起降權且不干擾人群與野生動物。重疊時從嚴。</div>'+statusBox()+
 '<p>獨立航空公告（BIRD 飛航情報區和機場 NOTAM）不在臨時圖層內，臨時區 0 筆仍可能有公告。</p>'+planeNote()+
 '<h3>休閒飛行 · 開放類別</h3><p>先完成適用的營運人註冊、機身標記及 A1/A3 訓練考試。保持目視，距地表最近點原則上不超過 120 m，不飛越聚集人群。禮讓有人機，避開救援行動。</p>'+
 '<p>電廠、醫院、警局、監獄及其他敏感設施 150 m 內須有管理方許可。未獲土地使用權、現場禁飛或會驚擾鳥類時勿起飛。</p>'+
 '<div class="actions">'+link('reg','冰島法規')+link('visitor','非歐盟旅客')+link('cat','開放類別')+'</div>'+
 '<h3>官方圖資與許可</h3><div class="actions">'+link('map','官方空域圖')+link('law','機場規則')+link('kef','KEF 申請')+link('port','其他機場')+link('bird','自然保育署')+link('apply','許可申請')+link('ice','瓦特納冰川')+link('thing','辛格維利爾')+'</div>'+
 '<h3>離線與隱私</h3><p>Safari 分享 → 加入主畫面。從主畫面開啟後，等網頁與三組圖資都備妥，再匯入行程。請實際切換飛航模式測試。系統清除儲存空間時需重新下載。</p>'+
 '<p>定位、收藏與行程在本機處理。線上底圖供應商會收到圖磚範圍，開啟天氣會送出約略座標至 Open-Meteo，導航會將選點送往 Google。可切換離線簡圖。</p>'+
 '<h3>資料限制</h3><p>第 3 版 · 保護區規則整理於 2026-12-26。圖資更新不會自動修訂文字。141 筆保護區按官方公告與管理計畫整理。日期含首尾日，按冰島時間。辛格維利爾核心區由園方附圖估算。巡護員同意區與野生動物棲地以地標提醒圈表示，並非法定界線，圈外仍可能屬於同一受限地點。色塊及時段結果均不構成飛行許可。</p>'+
 '<p class="muted">Samgöngustofa · Náttúruverndarstofnun · Natural Earth · IS 50V / Náttúrufræðistofnun（簡化道路）· Ferðamálastofa（部分景點）。'+anchor('licenses.txt','Leaflet / SunCalc 授權')+'</p>'}
function validTrip(t){return /^\d{4}-\d\d-\d\d$/.test(t?.start)&&Number.isFinite(Date.parse(t.start))&&Array.isArray(t.stops)&&t.stops.length>0&&t.stops.length<500&&t.stops.every(v=>Array.isArray(v)&&Number.isInteger(v[0])&&v[0]>=1&&v[0]<=90&&/^(?:([01]\d|2[0-3]):[0-5]\d)?$/.test(v[1])&&Object.hasOwn(places,v[2]))}
function stops(d){return trip?.stops.filter(s=>s[0]===d)||[]}
function stopStatus(k,t){
 const date=new Date(utcDate(day)+'T'+(t||'12:00')+'Z');
 const {all}=assess(zones,...places[k].slice(1),radius,0,date);
 const v=verdict(all);
 const schedule=v.type==='ban'&&v.why.match(/(?:全年 09:00–18:00|[0-9]+\/[0-9]+–[0-9]+\/[0-9]+(?:、[0-9]+\/[0-9]+–[0-9]+\/[0-9]+)?)[^。]{0,55}/);
 const brief=schedule?schedule[0].replace(/。.*$/,''):'';
 return esc((t?'':'12:00 · ')+v.title+(brief?' · '+brief:''));
}
function tripPanel(){
 let s=heading('我的行程','TRIP  /  僅存此裝置');
 if(!trip)return s+'<div class="box"><b>選取私人行程 JSON</b><p>從主畫面啟動後匯入一次，即可按日查看景點與預定時段。資料不會上傳至 GitHub。</p></div>'+btn('import','選取行程檔','primary')+'<h3>景點列表</h3>'+Object.keys(places).map(k=>row('place',places[k][0],'',k)).join('');
 const days=[...new Set(trip.stops.map(s=>s[0]))];
 return s+'<div class="tabs">'+days.map(d=>btn('day','D'+d,d===day?'on':'',d)).join('')+'</div><div class="row"><b>'+utcDate(day)+' · '+stops(day).length+' 站</b>'+btn('day','全日範圍','chip',day)+'</div>'+
 '<p class="muted">空白時段按中午 12:00 計。點景點看規定。合併行程使用該段開始時間。標記不是起飛點。</p>'+
 stops(day).map(([,t,k],i)=>{
  const status=stopStatus(k,t);
  return btn('stop','<strong>'+(t||'備案')+'</strong><span>'+esc(places[k][0])+'<small class="'+(/禁飛|避飛|不建議|勿起飛/.test(status)?'danger':'')+'">'+status+(k==='Kirkjufellsfoss'?' · 跨午夜請切換至次日':'')+'</small></span>','list',i)
 }).join('')+
 '<div class="actions">'+btn('import','重新匯入')+btn('removeTrip','清除行程')+'</div>';
}
function stopAt(i){
 let [,t,k]=stops(pickedDay)[i];sim=utcDate(pickedDay)+'T'+(t||'12:00');drawZones();place(k);
 if(!t)toast('備案未指定時間，暫以當日 12:00 查詢');
}
function place(k){const [n,y,x]=places[k];choose(y,x,n)}
function showDay(d){
 day=pickedDay=d;unwatch();point=null;sim=utcDate(d)+'T'+(stops(day).find(v=>v[1])?.[1]||'12:00');drawZones();drawMarkers();render();panel.scrollTop=0;big(false);
 const pts=stops(d).map(([,t,k])=>places[k].slice(1));
 map.invalidateSize();map.fitBounds(pts,{maxZoom:13,paddingTopLeft:[36,72],paddingBottomRight:[46,68],animate:false});
}
$('#file').onchange=async e=>{
 try{
 const f=e.target.files[0];if(!f)return;
 if(f.size>128000)throw Error();
 const t=JSON.parse(await f.text());if(!validTrip(t))throw Error();
 if(!save('trip',t))return;
 trip=t;showDay(t.stops[0][0]);toast('已匯入 '+trip.stops.length+' 筆行程');
 }catch{toast('無法辨識行程，請選擇配套的 JSON 檔')}finally{e.target.value=''}
};
function takeStar(i){let s=stars[i];choose(s.lat,s.lng,s.name)}
function bookmarks(){return heading('收藏地點','SAVED  /  僅存此裝置')+(stars.length?stars.map((s,i)=>'<div class="row">'+row('star',s.name,coord(s),i)+btn('del','移除','chip',i)+'</div>').join(''):'<div class="box">在地圖上點選位置後，按「收藏」即可儲存起飛候選點。</div>')}
function clock(){
 dialog('冰島時間 · UTC','<p class="muted">可預查季節與時段。日期含首尾日。未來可能新增臨時管制，天氣顯示即時資料。</p><h3>模擬日期與時間</h3><input type="datetime-local" id="dt" value="'+(sim||stamp(new Date()))+'"><div class="actions">'+btn('now','回到現在')+btn('setDate','開始模擬','primary')+'</div>');
}
function setClock(s){sim=s;modal.close();drawZones();openTab('home',false)}
function layers(){
 dialog('底圖與範圍','<div class="actions">'+tiles.map((t,i)=>btn('base',t[0],i===baseMode?'on':'',i)).join('')+'</div><p class="muted">交通局常設區及生效中的臨時限飛區一律標紅。紅色虛線表示臨時禁飛。</p><h3>限飛圖層</h3>'+
 Object.keys(feeds).map(k=>'<label class="line">'+feeds[k][0]+'<input type="checkbox" data-layer="'+k+'" '+(hidden.has(k)?'':'checked')+'></label>').join('')+
 '<p class="muted">關閉色塊仍會計算所有限制。無網路時顯示海岸與主要道路簡圖，僅供定位參考。</p><h3>顏色說明</h3>'+
 Object.entries(colors).map(([k,v])=>'<div class="line"><span><i class="dot" style="--c:'+v[0]+'"></i>'+v[3]+'</span></div>').join(''));
}
$('#body').onchange=e=>{let k=e.target.dataset.layer;if(k){e.target.checked?hidden.delete(k):hidden.add(k);drawZones()}};
$('#layers').onclick=layers;
$('#model').onclick=()=>dialog('選擇飛行機型','<div class="actions">'+['DJI Avata 2','DJI Mavic 2'].map((v,i)=>btn('plane',v,i===plane?'on':'',i)).join('')+'</div>'+planeNote()+link('spec','DJI Avata 2 規格'));
$('#sync').onclick=()=>openTab('info',true);
function sun(p){
 const d=dayTime();d.setUTCHours(12,0,0,0);
 const fmt=t=>stamp(t).slice(11)+(t.getUTCDate()===d.getUTCDate()?'':t<d?' 前日':' 次日');
 const ts=SunCalc.getTimes(d,p.lat,p.lng);
 const pair=(a,b)=>isFinite(a)&&isFinite(b)?fmt(a)+' – '+fmt(b):'無完整時段';
 const el=t=>SunCalc.getPosition(t,p.lat,p.lng).altitude*180/Math.PI;
 let intervals=[],from;
 for(let j=0;j<=1440;j++){
  const t=new Date(+d+(j-720)*60000),e=el(t),gold=e>=-4&&e<=6;
  if(gold&&!from)from=t;
  if(from&&(!gold||j===1440)){intervals.push(fmt(from)+' – '+(j===1440?'24:00':fmt(t)));from=null}
 }
 const state=el(ts.solarNoon)<-.833?'極夜或無日出':'午夜陽光或無日落';
 return '<h3>日照與攝影 · '+stamp(d).slice(0,10)+'</h3><div class="box">'+line('日出 → 日落',isFinite(ts.sunrise)?pair(ts.sunrise,ts.sunset):state)+line('黃金時段',intervals.join('<br>')||'當日無此角度')+'</div><p class="muted">冰島時間。黃金時段按太陽仰角 −4° 至 6° 逐分鐘估算，不含山勢與雲層遮蔽。</p>';
}
let metId=0;
function weather(){
 if(!point)return heading('天氣與光線','WEATHER  /  UTC')+'<div class="box">請先點選地圖或定位，再查看該處的天氣與日照。</div>'+btn('gps','定位','primary');
 return heading(point.name,'天氣與光線  /  UTC')+'<p class="muted">'+coord()+'</p>'+sun(point)+btn('clock','切換日期','chip')+'<h3>即時氣象 · 不隨模擬時間變動</h3><div id="wx">正在連線…</div><div id="kp"></div><div class="actions">'+btn('met','重新查詢')+anchor('https://en.vedur.is/','冰島氣象局')+'</div><p class="muted">10 m 高度模式資料，不能代表峽谷或飛行高度的陣風。Kp 為全球地磁指標，無法判定當地衛星定位品質。</p><p class="muted">'+anchor('https://open-meteo.com/','Open-Meteo · CC BY 4.0')+'　'+anchor('https://www.swpc.noaa.gov/','NOAA SWPC')+'</p>';
}
function fetchMet(){
 if(!point)return;
 const token=++metId,lat=point.lat.toFixed(3),lon=point.lng.toFixed(3);
 async function update(id,key,url,format){
  let data=read(key,null),stale=true;
  if(navigator.onLine)try{let value=await jsonFetch(url,16000);format(value);data=value;save(key,value);stale=false}catch{}
  if(token!==metId||tab!=='met'||!$(id))return;
  try{$(id).innerHTML='<div class="box">'+(stale?'<b class="danger">歷史快取，非即時</b>':'')+format(data)+'</div>'}catch{$(id).textContent='目前無法取得'+(id==='#kp'?' Kp':'氣象資料')}
 }
 update('#wx','wx-'+lat+'-'+lon,'https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=wind_speed_10m,wind_gusts_10m,cloud_cover,precipitation,wind_direction_10m&wind_speed_unit=ms',v=>{
  let c=v.current,dir=c.wind_direction_10m;
  const speed=v=>Number.isFinite(v)?v.toFixed(1)+' m/s':'—';
  return '<small>'+esc(timeText(c.time))+' UTC</small>'+line('風速 / 陣風',speed(c.wind_speed_10m)+' / '+speed(c.wind_gusts_10m))+line('風向（來向）',Number.isFinite(dir)?['北','東北','東','東南','南','西南','西','西北'][Math.round(dir/45)%8]+' '+dir+'°':'—')+line('降水量 · '+Math.round(c.interval/60)+' 分鐘',esc(c.precipitation??'—')+' mm')+line('雲量',esc(c.cloud_cover??'—')+'%');
 });
 update('#kp','kp','https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',a=>{let f=a.at(-1),k=f.Kp??f[1];if(!isFinite(Number(k)))throw Error();return line('地磁 Kp · 3 小時',esc(k))+'<small>'+esc(timeText(f.time_tag||f[0]))+' UTC 起</small>'});
}
function render(){
 const before=panel.scrollTop;
 $('#model').textContent=plane?'Mavic 2':'Avata 2';
 A('nav button').forEach(e=>e.classList.toggle('active',e.dataset.tab===tab));
 panel.innerHTML=({home:summary,trip:tripPanel,stars:bookmarks,met:weather,info})[tab]();
 panel.scrollTop=before;
 if(tab==='met')fetchMet();
 if(tab==='trip'&&$('.tabs .on'))$('.tabs').scrollLeft=$('.tabs .on').offsetLeft-115;
}
function openTab(t,expand=true){
 tab=t;big(expand);render();panel.scrollTop=0;
 if(t==='trip'&&trip){pickedDay=day;drawMarkers()}
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 const {tab:t,act:a,id}=el.dataset,i=+id;
 if(t){openTab(t,t!=='home'||!aside.classList.contains('big'));return}
 switch(a){
 case 'place':place(id);break;
 case 'hit':hit(i);break;
 case 'trip':case 'met':openTab(a);break;
 case 'day':showDay(i);break;
 case 'stop':stopAt(i);break;
 case 'import':$('#file').click();break;
 case 'removeTrip':if(confirm('移除此裝置上的行程？')){save('trip',null);trip=null;pickedDay=null;sim='';drawMarkers();drawZones();render()}break;
 case 'gps':$('#gps').click();break;
 case 'star':takeStar(i);break;
 case 'del':stars.splice(i,1);save('stars',stars);drawMarkers();render();break;
 case 'save':{
  let idx=stars.findIndex(s=>coord(s)===coord());
  if(idx>=0)stars.splice(idx,1);
  else{let name=prompt('收藏名稱',point.name);if(!name?.trim())return;stars.push({name:name.trim().slice(0,70),lat:point.lat,lng:point.lng})}
  save('stars',stars);drawMarkers();render();break}
 case 'plane':plane=i;save('plane',plane);render();$('#model').click();break;
 case 'base':baseMode=i;save('base',i);background();modal.close();break;
 case 'clock':clock();break;
 case 'now':setClock('');break;
 case 'setDate':{const s=$('#dt').value;if(!s||!isFinite(Date.parse(s+'Z')))return $('#dt').focus();setClock(s);break}
 case 'radius':dialog('飛行半徑','<div class="actions">'+[0,50,100,200,500,1000].map(v=>btn('r',v?dist(v):'僅選點',radius===v?'on':'',v)).join('')+'</div><label>自訂公尺數（0–5000）<input inputmode="numeric" type="number" id="r" min="0" max="5000" value="'+radius+'"></label><div class="actions">'+btn('custom','套用','primary')+'</div><p class="muted">圓圈只用於檢查周圍的管制區，並非可飛距離。定位誤差另計。</p>');break;
 case 'custom':case 'r':{
  const value=a==='r'?i:$('#r').valueAsNumber;
  if(!(value>=0&&value<=5000)){ $('#r').reportValidity();break }
  radius=Math.round(value);save('radius',radius);modal.close();drawMarkers();render();break}
 case 'copy':navigator.clipboard.writeText(coord()).then(()=>toast('已複製座標')).catch(()=>prompt('複製座標',coord()));break;
 case 'refresh':sync(true);break;
 }
});
let lastMinute=when();
setInterval(()=>{
 if(!sim&&lastMinute!==when()){lastMinute=when();drawZones();if(tab==='home')render()}
 if(!document.hidden&&Date.now()-lastSync>600000&&navigator.onLine)sync();
},20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!sim){drawZones();if(tab==='home')render()}if(Date.now()-lastSync>600000)sync()}});
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
 ready=true;if(tab==='info'||(tab==='home'&&!point))render()
 }).catch(()=>toast('網站快取失敗，請重新連線後再試'));
}
render();start().catch(e=>{console.error(e);toast('底圖或景點資料載入失敗，請重新整理');sync()});
