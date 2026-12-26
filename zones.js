'use strict';
// WFS raw files stay on the device. The outer dronemap_ice_json geometry is in
// Icelandic metres despite its CRS label. Use the embedded WGS84 projection.
const wfs='https://gis.natt.is/geoserver/samgongustofa/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=samgongustofa:';
const feeds={
 air:['交通局常設限飛',wfs+'dronemap_ice_json&outputFormat=application/json'],
 park:['自然保護區', 'https://gis.ust.is/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=fridlyst_svaedi:fridlyst_svaedi&outputFormat=application/json&srsName=EPSG:4326'],
 temp:['交通局臨時限飛',wfs+'skyndilokanir_dronar&outputFormat=application/json&srsName=EPSG:4326']
};
const links={
 canyon:'https://www.nattura.is/en/visit/fjadrargljufur',
 map:'https://kort.gis.is/mapview/?app=dronar&l=en',
 law:'https://island.is/en/drone-map',
 bird:'https://www.nattura.is/en/agency/drones-in-protected-areas',
 apply:'https://www.nattura.is/en/agency/permits-in-protected-areas',
 ice:'https://www.vatnajokulsthjodgardur.is/en/thenationalpark/drone-rules',
 thing:'https://www.thingvellir.is/en/administration/licensing/droneflying-for-personal-use',
 kef:'https://app.taktikal.is/f/3c7ce14e6f1f?iframe=false',
 port:'https://innanlandsflugvellir.is/innanlandsflugvellir/um-okkur/umsoknir-eydublod/beidni-um-dronaflug-i-nagrenni-flugvallar',
 notam:'https://www.avians.is/en/c-preflight-information/notam',
 cat:'https://island.is/en/open-category',reg:'https://island.is/en/drone-rules',
 fpv:'https://www.easa.europa.eu/en/faq/116511',old:'https://www.easa.europa.eu/en/faq/140559',
 visitor:'https://www.easa.europa.eu/en/faq/116519',spec:'https://www.dji.com/avata-2/specs'
};
const colors={
 ban:['#d9334e','#fff0f1','#a51531','一般遊客禁飛'],
 avoid:['#dc8a08','#fff6dd','#754500','不建議起飛'],
 general:['#078679','#e2f7ef','#086358','依一般規則可飛'],
 clear:['#70849c','#eef2f7','#354e6c','圖層未列禁飛']
};
function parseFeed(kind,d){
 if(!Array.isArray(d.features)||!Number.isFinite(Date.parse(d.timeStamp))||
  (kind!=='temp'&&!d.features.length)|| (typeof d.numberMatched==='number'&&d.numberMatched!==d.features.length))throw Error('不完整的圖資');
 return d.features.map(f=>{
  const a=f.properties,air=kind==='air',park=kind==='park';
  const geo=air?JSON.parse(a.geometry).horizontalProjection:f.geometry;
  const polys=geo.type==='Polygon'?[geo.coordinates]:geo.type==='MultiPolygon'?geo.coordinates:null;
  if(!polys?.length)throw Error('缺少範圍');
  let x1=180,x2=-180,y1=90,y2=-90;
  for(const p of polys){
   if(!p.length)throw Error('缺少外圈');
   for(const ring of p){
    if(ring.length<4||ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])throw Error('多邊形未封閉');
    for(const [x,y] of ring){
     if(!Number.isFinite(x)||!Number.isFinite(y)||x < -45||x>5||y<55||y>80)throw Error('座標系統不符');
     x1=Math.min(x,x1);x2=Math.max(x,x2);y1=Math.min(y,y1);y2=Math.max(y,y2);
    }
   }
  }
  const auth=air?JSON.parse(a.zoneauthority||'{}')?.name:'';
  return {kind,geo,polys,x1,x2,y1,y2,id:park?a.gid:a.identifier,
   name:String(air?a.name:park?a.site_name:(a.zoneType||'臨時限制')),auth,
   site:/^https:\/\/www\.nattura\.is\//.test(a.link)?a.link:null,
   start:a.effectiveDate,end:a.expirationDate,contact:a.contact,message:a.message};
 });
}
function timeText(t){return t?String(t).slice(0,16).replace('T',' '):'未列明'}
// Supplementary map shapes are separate from the live WFS counts. The two wildlife
// buffers and all ranger radii are planning margins, not statutory boundaries.
function localZones(){
 const feature=(gid,site_name,ring)=>({properties:{gid,site_name},geometry:{type:'Polygon',coordinates:[ring]}});
 const features=[feature(-1,'Þingvellir · Leirar 至湖岸核心區',thingCore)];
 const places=[
  ['Drekagil 山屋服務區',65.0384,-16.6102,1000],['Herðubreiðarlindir',65.1981,-16.2187,3000],
  ['Hvannalindir',64.8588,-16.2953,3500],['Kverkjökull',64.7043,-16.6287,4000],
  ['Sigurðarskáli 山屋服務區',64.74750,-16.63150,1000],['Snæfell 山屋服務區',64.80417,-15.64333,1000],
  ['Eldgjá',63.9488,-18.6393,5000],['Laki',64.07033,-18.23660,3000],
  ['Hafnarhólmi 海鸚棲地',65.54257,-13.75668,900],['Hvítanes 海豹棲地',65.99047,-22.8134,900]
 ];
 places.forEach(([name,y,x,r],i)=>{
  const ring=Array.from({length:64},(_,j)=>[x+r*Math.cos(j*Math.PI/32)/(111320*Math.cos(y*Math.PI/180)),y+r*Math.sin(j*Math.PI/32)/111200]);
  ring.push(ring[0]);features.push(feature(-2-i,name,ring));
 });
 return parseFeed('park',{features,timeStamp:'2026-12-26T00:00Z'}).map((z,i)=>({...z,local:true,margin:places[i-1]?.[3]}));
}
const parkByName=new Map(Object.entries(parkSources).map(([id,[name]])=>[name,Number(id)]));
const fixedBan=new Set([128,143,4,131,134,130,7,135,136,137,107,91,98,141,100]);
const restricted=new Set([16,18,63,104,132,138,147]);
const summer=new Set([145,80,19,45,55,101,93,94,58,139,42,127,5]);
const access={
 1:[501,701,'湖岸部分範圍限制通行'],2:[501,715,'禁止進入 Ástjörn 保護區'],
 6:[501,620,'北側粉腳雁繁殖地禁止進入'],11:[515,701,'進入須取得當地居住者同意'],
 15:[501,701,'湖畔部分區域限制進入'],32:[501,715,'內部 Ástjörn 保護區禁止進入'],
 34:[501,701,'指定繁殖區限制通行'],46:[415,715,'未經授權不得進入鳥類保護範圍'],
 56:[415,715,'一般遊客不得登上離島及礁岩'],64:[501,701,'相鄰湖畔部分範圍限制進入']
};
const localAdvice={
 3:'保護熔岩地貌與植被。避免驚擾鳥類或影響教堂活動，勿飛越遊客。',
 23:'火山口地貌受保護，勿損傷岩層。避開步道和觀景台人潮。',
 26:'避開兩座瀑布的觀景台、橋梁和步道人群。勿破壞熔岩或植被。',
 33:'管理計畫採一般飛行規則，禁止飛越聚集人群。避開島上鳥類。',
 48:'250 m 是漁網限制範圍。無許可不得上島，勿接近海鳥。',
 68:'2 km 是射擊限制範圍。無許可不得上島，勿接近海鳥。',
 72:'管理計畫要求避免飛行噪音干擾紀念物周邊。',
 79:'火山口管理計畫明訂採一般飛行規則。不得干擾步道上的遊客，米湖重疊區另受限制。',
 92:'外圍緩衝帶與瀑布本體分開判讀。勿進入 Skógafoss 禁飛區或靠近崖壁鳥巢。',
 96:'2 km 為射擊限制，勿登島或接近鳥群。',
 97:'地熱區請避開泡湯者、遊客及地熱地形，從合法開放處起降。',
 106:'海灣中的離島另有登島與鳥類限制，勿接近海鳥、海豹或飛入島嶼管制區。',
 108:'避開地熱景點人潮、火山作業與救援區，禁止干擾野生動物。',
 129:'景觀區內的 Gjáin、Háifoss og Granni 和 Hjálparfoss 三處自然紀念物全年排除休閒空拍。',
 133:'公告採一般飛行規則。避開地熱步道遊客與野生動物。',
 140:'管理計畫採一般飛行規則，內部 Stórurð 全年排除休閒空拍。',
 142:'公告明訂無人機採一般飛行規則，避開海鳥繁殖崖。',
 148:'羽毛峽谷管理計畫要求避開旅遊尖峰、築巢區，勿干擾遊客或動物。人多或有鳥群就不飛。'
};
function parkRule(z,m,h){
 const g=z.id,md=d=>Math.floor(d/100)+'/'+(d%100);
 const out=(type,why,ref='bird')=>({type,why,ref,label:ref==='bird'?'保育署規定':'園方規定'});
 const ban=(s,r)=>out('ban',s,r),avoid=(s,r)=>out('avoid',s,r),general=(s,r)=>out('general',s,r);
 if(z.local){
  if(g===-1){
   const s='全年 09:00–18:00 禁飛。僅限 09:00 前或 18:00 後，避開遊客及動物。依園方附圖估算，含約 100 m 安全餘裕。';
   return h>=540&&h<=1080?ban(s,'thing'):general('目前符合核心區時段。'+s,'thing');
  }
  if(g<=-10)return avoid('野生動物棲地周圍 '+z.margin+' m 為本站保守提醒圈，全年建議避開以免驚擾動物。');
  return avoid(z.name+' 全年須先取得巡護員口頭同意並由其登記，無固定開放時段。未獲同意勿飛。本站以地標周圍 '+z.margin+' m 提醒，圓圈為估算範圍。','ice');
 }
 if(parkSources[g]?.[0]!==z.name)return avoid('新版圖資新增或更名的保護區，離線規則尚未涵蓋。本站建議全日避開。');
 if(fixedBan.has(g))return ban('全年、全日不核發休閒空拍許可，清晨與深夜也不例外。');
 if(restricted.has(g))return ban('全年須先取得保育主管機關許可，沒有免許可的休閒飛行時段。');
 if(g===146)return ban('全年禁止使用無人機。救援、執法及法定管理例外不適用一般遊客。');
 if(g===60)return ban('Surtsey 限制登島與低空飛行，全年排除一般遊客空拍。');
 if(summer.has(g)){
  const start=g===5?615:501;
  const extra=({55:'其中 5/1–7/31 公告明禁飛行與登島。',139:'其中 5/20–8/20 為當地公告的繁殖管制期。',127:'5/10–8/10 非冰川區另禁低於 3,000 呎的飛行。',45:'4/15–7/15 禁止一般通行。',145:'遷徙與繁殖期另受當地許可規範。',93:'4/15–7/15 部分地點另限制通行。',94:'4/15–7/15 部分地點另限制通行。'})[g]||'';
  const period=md(start)+'–9/15 全日不核發休閒空拍許可。'+extra;
  const after=[5,19].includes(g)?'期外無這項時段限制。':[80,127,55,139,145].includes(g)?'期外保育署受理申請，無授權仍建議避開。':'期外仍須事先取得園區許可。';
  if(m>=start&&m<=915)return ban(period+after);
  if([19,5].includes(g))return general(period+'目前在當地季節限制之外，避開人群和野生動物。');
  if([80,127,55,139,145].includes(g))return avoid(period+'目前已過或尚未進入該期。保育署提供期外申請，本站對無授權遊客仍建議避開。');
  return ban(period+'期外仍有園區許可制，未獲准勿飛。');
 }
 if([37,73,86,150].includes(g)){
  const periods=({37:[[420,720]],73:[[415,801]],86:[[501,715]],150:[[401,731],[820,1020]]})[g];
  const schedule=periods.map(([a,b])=>md(a)+'–'+md(b)).join('、')+(g===150?' 遷徙及繁殖期':' 繁殖期')+'全日禁飛。';
  return periods.some(([a,b])=>m>=a&&m<=b)?ban(schedule+(g===86?'一般遊客無例外。':'無專案許可不得起飛。')):general(schedule+'目前在管制期外，仍須避開鳥群和巢區。');
 }
 if(g===44)return general('園區其餘範圍未設固定時段，避開遊客與動物。Leirar 至湖岸核心區另限 09:00 前或 18:00 後。','thing');
 if(g===115)return general('一般區可休閒飛行，避開尖峰、縮短飛行，不靠近或飛越他人，驚擾動物立即停飛。園內禁飛區、限時區優先。Drekagil、Sigurðarskáli、Snæfell 山屋服務區及 Herðubreiðarlindir、Hvannalindir、Kverkjökull、Eldgjá、Laki 須巡護員口頭同意。','ice');
 if(g===38)return avoid('瀑布東岸屬私有地，西岸峽谷時段不適用。本站預設沒有在此起降的土地授權，建議全年避開。','ice');
 if(g===74)return avoid('Kistufjörður 至 Kistuhöfði、Grjóteyrarklakk 一帶全年禁飛。其餘地段保護鳥類，4/20–7/20 為繁殖期。本站對整個濕地採避飛建議。');
 if(g===122)return avoid('凡可能干擾動物或遊客的飛行全年須特許。本站按觀光空拍有干擾風險處理。');
 if(g===29)return avoid('進入峽谷必須由巡護員陪同。基於進入限制與落石風險，全年建議避開。');
 if([49,70,95].includes(g))return avoid('全年不得擅自登島，無登島授權時不要在此起降，亦勿飛近鳥群。');
 if(g===59)return avoid('當地公告禁止在島旁製造不必要的飛行噪音。為保護海鳥，全年建議避開。');
 if(access[g]){
  const [a,b,why]=access[g],s=md(a)+'–'+md(b)+' '+why+'。';
  return m>=a&&m<=b?avoid(s+'因繁殖地通行限制，本站建議整區避飛。'):general(s+'目前在通行管制期外，未列額外飛行時段。');
 }
 const note=localAdvice[g]||([10,12,13,14,17,35,47,54,66,77,84,102,109].includes(g)?
 '湖岸、濕地或海岸有野鳥活動時，避開停棲及繁殖地，不追拍。':
 [27,99,120,144].includes(g)?'僅計算戶外空域。勿從洞內、礦坑或遮蔽目視的位置起飛。':
 '從開放且有使用權的地點起降，避開人群、野生動物和築巢區。');
 return general('地方公告未列額外無人機禁飛時段。'+note);
}

function rule(z,dt){
 const m=(dt.getUTCMonth()+1)*100+dt.getUTCDate(),h=dt.getUTCHours()*60+dt.getUTCMinutes();
 if(z.kind==='park')return parkRule(z,m,h);
 const n=z.name;
 const red=(why,ref='bird',label='主管機關規定')=>({type:'ban',why,ref,label});
 if(z.kind==='temp'){
  if(dt<Date.parse(z.start)||dt>Date.parse(z.end))return null;
  return red(timeText(z.start)+' ～ '+timeText(z.end)+' UTC。臨時管制生效中，請勿起飛。'+(z.contact||''),'map','官方空域圖');
 }
 // UGZ is always red for unauthorised recreational visitors, even during a park window.
 const ice=why=>red(why+' 本站按交通局限飛區處理，遊客避飛。','ice','園方規定');
 function limit(range,a,b,why){
  const ok=h<a*60||h>b*60;
  return ice(range+' 園方僅開放 '+String(a).padStart(2,'0')+':00 前或 '+b+':00 後。'+(ok?'目前符合園方時段。':'目前在禁飛時段。')+why);
 }
 if(n==='Jökulsárlón'){
  if(z.x2-z.x1<.05)return ice('遊客集中核心區全年、全日禁飛。4/15–7/15 為鳥類保護期。');
  if(m>=415&&m<=715)return ice('冰河湖及鑽石沙灘指定區 4/15–7/15 鳥類保護期全日禁飛。');
  const slot=m<=121||m>=1122?['11/22–1/21',12,14]:m<=221||m>=1022?['1/22–2/21、10/22–11/21',11,15]:m<=321||m>=922?['2/22–3/21、9/22–10/21',10,17]:['3/22–4/14、7/16–9/21',9,18];
  return limit(...slot,'限非核心區，避讓直升機。4/15–7/15 全天禁飛。');
 }
 if(n==='Dettifoss'){
  const why='西岸僅限峽谷上空，勿越過最北觀景台。';
  if(m>=1101||m<301)return ice('11/1–2 月底園方不限時段。'+why);
  return m>=501&&m<=831?limit('5/1–8/31',8,18,why):limit('3/1–4/30、9/1–10/31',10,16,why);
 }
 if(n==='Skaftafellsjökull'){
  const slot=m>=501&&m<=915?['5/1–9/15',9,18]:m>=301&&m<=1031?['3/1–4/30、9/16–10/31',10,17]:['11/1–2 月底',11,15];
  return limit(...slot,'僅限冰舌前方指定區。'+(m===915?'9/15 兩時段重疊，採較嚴者。':''));
 }
 if(['Skaftafell','Askja','Jökulsárgljúfur'].includes(n))return ice('瓦特納冰川國家公園全年休閒禁飛分區。');
 const gid=parkByName.get(n);
 if(gid){
  const p=parkRule({id:gid,name:n},m,h);
  if(p.type==='ban')return red(p.why,p.ref);
  return red('交通局限飛範圍優先，無授權請勿起飛。'+(summer.has(gid)?p.why:''), 'map','交通局地圖');
 }
 if(/flugvöllur/i.test(n))return red('定期航班機場管制範圍，未持機場授權請勿起飛。',n.startsWith('Keflavík')?'kef':'port','機場規定');
 return red('交通局常設限飛區，一般遊客無特別授權，請勿起飛。','law','空域規定');
}
// Ray casting with holes. Distance is a local metric approximation to each segment.
function measure(z,lat,lng,limit=Infinity){
 const k=111320*Math.cos(lat*Math.PI/180),j=111200;
 if(Math.max(0,z.x1-lng,lng-z.x2)*k>limit||Math.max(0,z.y1-lat,lat-z.y2)*j>limit)return null;
 let min=Infinity,inside=false;
 for(const poly of z.polys){
  let hit=false;
  for(const ring of poly){
   let [a,b]=ring[0];a=(a-lng)*k;b=(b-lat)*j;
   for(let i=1;i<ring.length;i++){
    const x=(ring[i][0]-lng)*k,y=(ring[i][1]-lat)*j,dx=x-a,dy=y-b;
    if((b>0)!==(y>0)&&a-b*dx/dy>0)hit=!hit;
    const t=Math.max(0,Math.min(1,-(a*dx+b*dy)/(dx*dx+dy*dy||1)));
    min=Math.min(min,(a+t*dx)**2+(b+t*dy)**2);a=x;b=y;
   }
  }
  inside ||=hit;
 }
 return {inside:inside||min<.01,d:Math.sqrt(min)};
}
function assess(zones,lat,lng,radius,error,dt){
 let closest=Infinity,near=null,all=[];
 for(const z of zones){
  const r=rule(z,dt);if(!r)continue;
  const v=measure(z,lat,lng,Math.max(radius+error,closest));if(!v)continue;
  if(v.d<closest){closest=v.d;near=z}
  if(v.inside||v.d<=radius+error)all.push({...v,z,...r});
 }
 const priority={temp:0,air:1,park:2};
 return {all:all.sort((a,b)=>Number(b.inside)-Number(a.inside)||Object.keys(colors).indexOf(a.type)-Object.keys(colors).indexOf(b.type)||priority[a.z.kind]-priority[b.z.kind]||Number(!!b.z.local)-Number(!!a.z.local)||a.d-b.d),closest,near};
}
// Search hits must land inside the named polygon, including concave islands and
// polygons with holes. Sample cross-sections and keep an interior midpoint.
function zonePoint(z){
 let best=0,point;
 for(let j=0;j<17;j++){
  const y=z.y1+(z.y2-z.y1)*(j+.5)/17;
  for(const poly of z.polys){
   const xs=[];
   for(const ring of poly){
    for(let i=1;i<ring.length;i++){
     const [a,b]=ring[i-1],[c,d]=ring[i];
     if((b>y)!==(d>y))xs.push(a+(c-a)*(y-b)/(d-b));
    }
   }
   xs.sort((a,b)=>a-b);
   for(let i=1;i<xs.length;i+=2){
    const width=xs[i]-xs[i-1];
    if(width>best){best=width;point=[y,(xs[i]+xs[i-1])/2]}
   }
  }
 }
 return point||z.polys[0][0][0].slice(0,2).reverse();
}
