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
 check:['#70849c','#eef2f7','#354e6c','未確認，先別飛'],
 time:['#dca009','#fff7d8','#815b00','須核對園區分界'],
 clear:['#099382','#e2f7ef','#086358','未命中已載入區域']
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
// The visitor decision and the legal details deliberately have different jobs.
// Park time windows never override the transport authority's restriction layer.
function rule(z,dt){
 const detail=sourceRule(z,dt);
 if(!detail)return null;
 if(z.kind==='temp')return {...detail,type:'ban',reason:'臨時管制生效中，請勿起飛。'};
 if(z.kind==='air'||detail.type==='permit'){
  const reason=detail.type==='ban'&&!detail.why.includes('時段')?detail.why:z.kind==='air'?
   '交通局標示的限飛區。一般遊客未持特別授權，請避開。':
   '本區須事先取得許可。一般旅遊空拍請避開。';
  return {...detail,type:'ban',reason};
 }
 return detail;
}
function sourceRule(z,dt){
 const m=(dt.getUTCMonth()+1)*100+dt.getUTCDate(),h=dt.getUTCHours()*60+dt.getUTCMinutes();
 const n=z.name,g=z.kind==='park'?z.id:0;
 const R=(type,why,ref='bird',label='官方規定')=>({type,why,ref,label});
 if(z.kind==='temp'){
  if(dt<Date.parse(z.start)||dt>Date.parse(z.end))return null;
  return R('temp',timeText(z.start)+' ～ '+timeText(z.end)+' UTC。暫停起飛，查閱原公告。'+(z.contact||''),'map','官方空域圖');
 }
 if([128,143,4,131,134,130,7,135,136,137,107,91,98,141,100].includes(g)||
 /^(Akurey$|Drangar$|Dyrhólaey$|Geysir |Goðafoss$|Gullfoss$|Látrabjarg$|Skógafoss$|Ströndin við Stapa)/i.test(n))
  return R('ban','自然保育署不核發此區的一般休閒空拍許可。');
 if([145,80,19,45,55,101,93,94,58,139,42,127,5].includes(g)||/^(Fjallabak|Þjórsárver|Hornstrandir|Hólmanes|Dynjandi|Ingólfshöfði|Lundey|Flatey|Blikastaðakró)/.test(n)){
  const fj=g===5||n==='Fjallabak';
  if(m >= (fj?615:501)&&m<=915)return R('ban',(fj?'6/15':'5/1')+'–9/15 自然保育署不核發休閒空拍許可。');
  return R('permit','季節管制期外仍需核對個別規定。自然保育署可受理申請，未獲准前不得起飛。','bird','季節規定');
 }
 if(n==='Jökulsárlón'){
  if(m>=415&&m<=715)return R('ban','冰河湖及鑽石沙灘指定區 4/15–7/15 為鳥類保護期。','ice');
  if(z.x2-z.x1<.05)return R('ban','遊客集中核心區全年限制，請比對園方紅色區域。','ice');
  let [a,b]=m<=121||m>=1122?[12,14]:m<=221||m>=1022?[11,15]:m<=321||m>=922?[10,17]:[9,18];
  return windowRule(a,b,'僅限園方指定區，避開直升機、遊客及核心禁飛區。');
 }
 function windowRule(a,b,why){
  const ok=h<a*60||h>b*60;
  return R(ok?'time':'ban',(ok?'僅符合園方時段，仍按禁飛處理。':'目前時段禁止。')+'限 '+a+':00 前或 '+b+':00 後。'+why+' 此時段不解除交通局圖層的限制。','ice');
 }
 if(n==='Dettifoss'){
  let why='西側僅峽谷上空，勿越過最北觀景台。';
  if(m>=1101||m<301)return R('time','園方冬季未設時段。'+why+' 仍須核對交通局限制。','ice');
  return m>=501&&m<=831?windowRule(8,18,why):windowRule(10,16,why);
 }
 if(n==='Skaftafellsjökull'){
  let [a,b]=m>=501&&m<915?[9,18]:m>=915&&m<1101?[10,17]:m>=301&&m<501?[10,18]:[11,15];
  if(m===915)return R('check','園方換季日期重疊，先確認當日時段及位置。','ice');
  return windowRule(a,b,'僅冰舌前方指定區，勿進入其他 Skaftafell 區域。');
 }
 if(['Skaftafell','Askja','Jökulsárgljúfur'].includes(n))return R('ban','瓦特納冰川國家公園休閒禁飛分區。請核對園方指定例外區界。','ice');
 if(g===115)return R('time','這是瓦特納冰川全園邊界。請核對園方分區圖，避開禁飛區。Laki、Eldgjá 等地點未獲巡護員同意不得飛行。','ice','查看分區圖');
 if(g===44)return R('time','僅 Leirar 至湖岸核心區限 09:00 前或 18:00 後。'+(h<540||h>1080?'目前符合該時段。':'目前核心區禁飛。')+' 圖示為全園，請另查紅框。','thing','核心區紅框');
 if(g===148)return R('check','羽毛峽谷屬自然紀念物，請先查園方公告、現場禁飛標誌與許可要求。','canyon');
 if(g===38)return R('check','不能將西岸峽谷的時段套用至東岸、私人土地或整個自然紀念物。','ice');
 if(z.kind==='park')return R('check','此為保護區邊界。依各區公告核對是否須申請，未釐清前勿飛。');
 if(/flugvöllur/i.test(n))return R('permit','定期航班機場受限區。特殊授權與障礙物高度例外不由此圖判定。',n.startsWith('Keflavík')?'kef':'port','機場申請');
 if(z.auth==='Náttúruverndarstofnun')return R('permit','交通局列為受限區，沒有確認一般遊客適用的例外。','bird','保護區規定');
 return R('permit','交通局列為受限區。敏感設施一般須避開 150 公尺，例外須有管理方授權。','law','法規與主管單位');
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
 return {all:all.sort((a,b)=>Number(b.inside)-Number(a.inside)||Object.keys(colors).indexOf(a.type)-Object.keys(colors).indexOf(b.type)||priority[a.z.kind]-priority[b.z.kind]||a.d-b.d),closest,near};
}
