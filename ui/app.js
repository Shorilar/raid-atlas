import {msg,language,locale,setLanguage,localTask,floorLabel,count,notice} from './i18n.mjs'
let raidExits=null,readFailed=false
import {roomLayer,commonFloor} from './interior.mjs'
import {requirement,goalsFor,hideoutLevels,remainingUpgrades,armorStats} from './needs.mjs'
import {exitRange,exitTint} from './minimap.mjs'
import {exitAnchor} from './minefields.mjs'
import {project,floorAt,floorRange,loadDrawing} from './geo.mjs'
import {chart,centerMap,focus,focusGoal,resetChart} from './chart.js'
const api=window.atlas,call=api.call,$=s=>document.querySelector(s),app=$('#app')
const {cfg,maps,modes,defaults,hotkey,backup,shots,logs:initial}=await call('boot')
cfg.language=setLanguage(cfg.language)
const state={cfg,area:null,land:null,pos:null,goals:[],markers:[]}
let logs=initial,page=cfg.profiles?'home':'setup',lastPage='home',mode=cfg.mode||logs.mode||'pve',map=cfg.map|| (maps[logs.lastMap]?logs.lastMap:'customs')
let data,items,tasks,active,completed,questId,itemId,search='',status='active',tool='pin',mapLoad=0,busy=false,timer,profileEdit,raidId,showCodes=false
Object.assign(cfg,{mode,profiles:cfg.profiles||{},map,radius:cfg.radius||85,loot:cfg.loot??true,locks:cfg.locks??true,stairs:cfg.stairs??true,mini:cfg.mini??true,marks:cfg.marks||{},autoFloor:cfg.autoFloor??true,follow:cfg.follow??true})
for(const k of Object.keys(modes))cfg.profiles[k]??={enabled:logs.seen.includes(k)||k===mode,level:1,faction:'',manual:{},objectives:{},hide:{}}
delete cfg.limit
for(const p of Object.values(cfg.profiles))delete p.plans
cfg.readExits??=true
for(const key of ['track','ghostHud','ghostLearn','ghostWalk','ghostRun','ghostTurn'])delete cfg[key]
delete cfg.landmarks
cfg.routes??={}
cfg.exitNames??=true
cfg.transits??=true
cfg.mines??=true
cfg.flareZones??=true
delete cfg.walkSpeed
delete cfg.runSpeed
cfg.miniSize??=264;cfg.iconScale??=55;cfg.opacity??=.72
let binding=null,manualFloor='auto',keyReady=hotkey
const profile=()=>cfg.profiles[mode]
const save=()=>call('save',cfg)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=n=>`<i data-lucide="${n}"></i>`
const btn=(k,t,i='',cl='',v='')=>`<button data-c="${k}" data-v="${esc(v)}" class="${cl}">${i?icon(i):''}${t}</button>`
const tag=(t,c='')=>`<span class="badge ${c}">${t}</span>`
const opts=(obj,v)=>Object.entries(obj).map(([k,n])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(n)}</option>`).join('')
const select=(id,obj,v)=>`<select id="${id}">${opts(obj,v)}</select>`
const toggle=(k,label)=>`<label class="row tight"><input type="checkbox" data-set="${k}" ${cfg[k]?'checked':''}>${label}</label>`
const money=n=>n?Number(n).toLocaleString(locale)+' ₽':'—'
const time=t=>t?new Date(t).toLocaleString(locale,{dateStyle:'short',timeStyle:'short'}):'—'
const norm=s=>String(s||'').toLowerCase().replaceAll('ı','i').normalize('NFD').replace(/[^a-z0-9]/g,'')
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const pages={home:['Ana merkez','layout-dashboard'],map:['Harita','map'],quests:['Görevler','clipboard-check'],items:['Eşyalar','package-search'],settings:['Ayarlar','settings-2']}
const statuses={active:'Aktif',done:'Tamamlandı',failed:'Başarısız',idle:'Bekliyor',all:'Tümü'}
function notify(text){const el=$('#toast');el.textContent=notice(text);el.className='show';clearTimeout(timer);timer=setTimeout(()=>el.className='',3600)}
function progress(k,id){
 const log=logs.profiles[k][id]||(cfg.profiles[k].origin===logs.folder&&cfg.profiles[k].history?.[id]),manual=cfg.profiles[k].manual[id]
 return manual&&(!log||manual.time>=log.time)?manual.state:log?.state||'idle'
}
function remember(){
 if(!logs.folder)return
 let changed=false
 for(const [k,profile] of Object.entries(cfg.profiles)){
  if(profile.origin!==logs.folder){profile.history={};profile.hideHistory={};profile.origin=logs.folder;changed=true}
  profile.hideHistory??={}
  for(const [area,event] of Object.entries(logs.hideout[k])){
   if((profile.hideHistory[area]?.time??0)<=event.time&&
      (profile.hideHistory[area]?.time!==event.time||profile.hideHistory[area]?.level!==event.level)){
    profile.hideHistory[area]=event;changed=true
   }
  }
  for(const [id,event] of Object.entries(logs.profiles[k])){
   if(profile.history[id]?.time!==event.time||profile.history[id]?.state!==event.state){profile.history[id]=event;changed=true}
  }
 }
 if(changed)save()
}
function update(){
 state.hideout=hideoutLevels(data.stations,{...(profile().origin===logs.folder?profile().hideHistory:{}),...logs.hideout[mode]})
 tasks=data.tasks.map(t=>({...localTask(t),state:progress(mode,t.id)}))
 active=tasks.filter(t=>t.state==='active');completed=tasks.filter(t=>t.state==='done')
 items=data.items
 state.markers=cfg.marks[map]??=[]
 state.transits=data.layers?.[map]?.transits||[]
 state.mines=data.layers?.[map]?.mines||[]
 state.flares=data.layers?.[map]?.flares||[]
 const eligible=active.filter(t=>!profile().faction||!['USEC','BEAR'].includes(t.faction)||t.faction===profile().faction)
 state.goals=goalsFor(eligible,map,profile().objectives)
}
async function catalog(){
 data=await call('data',mode);update()
 if(!data.layers?.woods?.flares||!data.updated||Date.now()-Date.parse(data.updated)>20*60*1000)call('refresh',mode)
}
function languagePicker(){
 return `<label class="row tight language">${icon('languages')}<span>${msg('Dil')}</span>${select('language',{tr:'Türkçe',en:'English'},language)}</label>`
}
function folderBox(){return `<div class="card mt"><div class="between"><div class="row"><div class="icon">${icon('folder-open')}</div><div><h4>${logs.folder?msg('Oyun klasörü bulundu'):msg('Oyun klasörü seç')}</h4><div class="path">${esc(logs.folder||msg('Escape from Tarkov veya Logs klasörünü seç.'))}</div></div></div><div class="actions">${btn('auto',msg('Otomatik'))}${btn('browse',msg('Göz at'))}</div></div>
<div class="rule"></div><div class="between wrap"><small>${count(logs.total,'oturum klasörü')} · ${msg('Sadece okuma')}</small>${Object.keys(modes).map(k=>{const list=Object.values(logs.profiles[k]);return `<small>${modes[k]} &nbsp; <b class="green">${list.filter(x=>x.state==='done').length} ${msg('bitti')}</b> · ${list.filter(x=>x.state==='active').length} ${msg('aktif')}</small>`}).join('')}</div></div>`}
function setup(){
 return `<div class="setup"><div><div class="between"><div class="eyebrow">${msg('OPERATÖR PROFİLİ')}</div>${languagePicker()}</div><h1>${msg('Hangi modlarda oynuyorsun?')}</h1><p class="mb">${msg('Her modun görev geçmişi, seviyesi ve tarafı ayrı kaydedilir. Loglarda gördüğümüz modları işaretledik.')}</p>
 <div class="grid">${['regular','pvp-season','pve'].map((k,i)=>{
 const p=profileEdit[k]
 return `<div class="mode ${p.enabled?'checked':''}" data-mode="${k}"><div class="between"><div class="icon">${icon(['crosshair','trophy','shield-check'][i])}</div><div class="space"></div>${logs.seen.includes(k)?tag(msg('Logda bulundu'),'green'):''}<input aria-label="${modes[k]}" type="checkbox" data-enable="${k}" ${p.enabled?'checked':''}></div>
 <div><h2>${modes[k]}</h2><p>${[msg('Diğer oyunculara karşı standart profil.'),msg('Sezon boyunca ayrı ilerleme ve görevler.'),msg('Solo veya arkadaşlarınla ortak PvE raidleri.')][i]}</p></div>
 <label>${msg('PMC seviyesi')}</label><div class="row tight">${btn('step','−','','','-1')}<input type="number" min="1" max="79" value="${p.level}" data-level="${k}">${btn('step','+','','','1')}</div>
 <input type="range" min="1" max="79" value="${p.level}" data-level="${k}"><label>${msg('Taraf')}</label><div class="row tight">${['BEAR','USEC'].map(n=>btn('side',n,'',p.faction===n?'on':'',n)).join('')}</div></div>`
 }).join('')}</div>${folderBox()}<div class="between mt"><small>${msg('Seviye ve tarafı daha sonra Ayarlar’dan değiştirebilirsin.')}</small><div class="row">${lastPage==='settings'?btn('page',msg('İptal'),'','ghost','settings'):''}${btn('finish',msg('Kaydet ve devam et'),'arrow-right','primary')}</div></div></div></div>`
}
function sidebar(){return `<aside><div class="tiny">${msg('PROFİL')}</div>${select('mode',Object.fromEntries(Object.entries(modes).filter(([k])=>cfg.profiles[k].enabled)),mode)}
 <div class="hint mut">${msg('Sv.')} ${profile().level} &nbsp; / &nbsp; ${profile().faction||msg('Taraf seçilmedi')}</div><div class="rule"></div>
 ${Object.entries(pages).map(([k,[t,i]])=>btn('page',msg(t),i,k===page?'on':'',k)).join('')}
 <div class="space"></div><div class="card" style="padding:11px"><div class="row tight ${logs.folder?'green':'mut'}"><i class="dot"></i> ${logs.folder?msg('Log takibi açık'):msg('Klasör yok')}</div><small>${count(logs.total,'oturum klasörü')}</small></div>
 <div class="hint"><kbd>${esc(cfg.keys.world||"—")}</kbd> &nbsp; ${keyReady?msg('Harita'):msg('Uygulama içi')}</div>${backup?`<small class="hint">Ctrl + Shift + M</small>`:''}</aside>`}
function heading(title,sub,actions=''){return `<div class="between mb"><div><h1>${title}</h1><p>${sub}</p></div><div class="row">${actions}</div></div>`}
function itemIcon(i){return `<img loading="lazy" alt="" class="itemimage" src="https://assets.tarkov.dev/${i.id}-icon.webp">`}
function home(){
 const relevant=active.filter(q=>q.maps.includes(map)),deals=items.filter(i=>i.price&&i.avg>10000&&i.price<i.avg&&i.price>i.avg*.12).sort((a,b)=>a.price/a.avg-b.price/b.avg).slice(0,5)
 const ratio=Math.round(completed.length/(tasks.length||1)*100)
 return heading(msg('Ana merkez'),`${modes[mode]} · ${logs.raid?msg('Raid başladı'):msg('Raid öncesi')} · ${msg('Son veri')} ${time(data.updated)}`,btn('refresh',busy?msg('Güncelleniyor'):msg('Yenile'),'refresh-cw'))+
 `<div class="dash"><div class="card hero"><canvas id="preview"></canvas><div><div class="eyebrow">${msg('DÜNYA HARİTASI')}</div><h2>${maps[map]}</h2><p>${count(relevant.length,'aktif görev')} · ${count(state.goals.length,'konumlu hedef')}</p>${btn('page',msg('Haritayı aç'),'map','primary','map')}</div></div>
 <div class="card"><div class="between"><h3>${msg('Görev ilerlemesi')}</h3>${btn('page','','arrow-up-right','ghost','quests')}</div>
 <div class="between"><div class="stat">${completed.length}<span> / ${tasks.length}</span></div><h3 class="gold">${ratio}%</h3></div><div class="progress"><div style="width:${ratio}%"></div></div><div class="between"><span class="mut">${msg('Aktif görev')}</span>${tag(active.length,'gold')}</div><small>${msg('Katalogda eşleşen tamamlanmış görevler')}</small></div>
 <div class="card"><div class="between"><h3>${msg('Flea fırsatları')}</h3>${btn('page',msg('Tüm eşyalar'),'arrow-up-right','ghost','items')}</div><small>${msg('24 saat ortalamasına göre en düşük teklifler')}</small>
 ${deals.map(i=>`<div class="row ticker" data-c="item" data-v="${i.id}">${itemIcon(i)}<div class="space cut">${esc(i.name)}<br><small>${msg('Ort.')} ${money(i.avg)}</small></div><b>${money(i.price)}</b>${tag('−'+Math.round((1-i.price/i.avg)*100)+'%','green')}</div>`).join('')||`<p>${msg('Fiyat verisi bekleniyor.')}</p>`}</div>
 <div class="card"><div class="between"><h3>${msg('Promo kodları')}</h3>${btn('source','','external-link','ghost','promo')}</div><small>Tarkov Guide · ${data.codes.date||'—'} · ${msg('Geçerlilik değişebilir')}</small>
 ${data.codes.list.slice(0,showCodes?100:5).map(c=>`<div class="between ticker" data-c="copy" data-v="${esc(c)}"><b class="cut gold">${esc(c)}</b>${btn('copy','','copy','ghost',c)}</div>`).join('')||`<p>${msg('Listelenen kod yok.')}</p>`}
 ${data.codes.list.length>5?btn('codes',showCodes?msg('Daralt'):msg('Tüm kodlar')+' ('+data.codes.list.length+')','chevrons-up-down','ghost full'):''}</div></div>`
}
function preview(){
 const el=$('#preview'),d=state.land;if(!el||!d)return
 const ctx=el.getContext('2d');el.width=el.clientWidth*2;el.height=el.clientHeight*2
 const {geo,layers}=state.drawing,r=geo.rect
 const s=Math.max(el.height/r.h,el.width*.88/r.w)
 ctx.translate(el.width*.69,el.height*.52);ctx.rotate(-.24);ctx.scale(s,s);ctx.drawImage(layers.base,-r.w/2,-r.h/2,r.w,r.h)
 for(const [list,c] of [[state.visibleExits||[],exitTint(state.exitVerified)],[state.goals.flatMap(o=>o.points),'#ffbd59']]){
  for(const p of list){
   const q=project(geo,p),x=q.u-r.u-r.w/2,y=q.v-r.v-r.h/2
   ctx.beginPath();ctx.arc(x,y,6/s,0,7);ctx.fillStyle=c;ctx.fill();ctx.strokeStyle='#151a1d';ctx.lineWidth=2/s;ctx.stroke()
  }
 }
}
function objectives(t,filter=false){
 return t.objectives.filter(o=>!filter||!o.maps.length||o.maps.includes(map)).map(o=>`<label class="row start line"><input type="checkbox" data-obj="${o.id}" ${profile().objectives[o.id]?'checked':''}><span>${esc(o.text)} ${o.count>1?' × '+o.count:''} ${o.optional?msg('(isteğe bağlı)'):''}</span></label>`).join('')
}
function availableExits(){
 return logs.raid?.map===map&&logs.raid?.mode===mode?raidExits:null
}
function exitList(){
 const all=data?.exits?.[map]||state.area?.exits||[]
 const read=availableExits()
 const listed=read?.length?all.filter(e=>read.includes(e.name)):all.filter(e=>!e.scav)
 const d=state.drawing
 if(!d?.perimeter||!state.flares?.length)return listed
 if(d.anchorSource!==state.flares){
  d.anchorSource=state.flares
  d.anchors=state.flares.map(f=>({name:f.name,point:exitAnchor(f,d.perimeter,state.mines)}))
 }
 return listed.map(e=>{
  const anchor=d.anchors.find(a=>a.name===e.name||e.aliases?.includes(a.name))
  return anchor?.point?{...e,...anchor.point,flare:true,note:'Flare kullanacağın yeri oyundaki bildirimden doğrula.'}:e
 })
}
function exitPanel(){
 const verified=availableExits()?.length
 const list=exitList()
 const waiting=logs.raid?.map===map&&logs.raid.mode===mode&&cfg.readExits&&!verified
 const waitingText=readFailed?msg('Liste okunamadı. O + O ile tekrar dene.'):msg('Başlangıç listesi bekleniyor.')
 return `<details open class="raidExits"><summary>${verified?msg('Aktif çıkışlar'):msg('Çıkışlar')} · ${verified||(!waiting?list.length:'…')}</summary>
 ${waiting?'<p>'+waitingText+`</p>`:!verified?`<small>${msg('Haritadaki olası çıkışlar')}</small>`:''}
 ${waiting?'':list.map(e=>`<button class="exitRow" data-c="showExit" data-v="${esc(e.name)}"><span>↗ ${esc(e.name)}</span><small>${state.pos?Math.round(dist(state.pos,e))+' m':''}</small></button>`).join('')}</details>`
}
function transitPanel(){
 if(!cfg.transits||!state.transits.length)return ''
 return `<details open><summary style="color:#ff984f">Transit · ${state.transits.length}</summary>`+
  state.transits.map((o,i)=>`<button class="transit" data-c="showTransit" data-v="${i}"><span>⇄ ${esc(o.name)}</span><small>${state.pos?Math.round(dist(state.pos,o))+' m':''}</small></button>`).join('')+'</details>'
}
function uses(i){
 const quests=tasks.filter(q=>i.quests.includes(q.id)&&q.state!=='done'&&(!profile().faction||!['USEC','BEAR'].includes(q.faction)||q.faction===profile().faction))
  .map(q=>({...q,need:requirement(q,i.id,profile().objectives)})).filter(q=>q.need!==null)
 return {quests,hide:remainingUpgrades(i,state.hideout,profile().hide)}
}
function best(i){const b=i.best;return b?b[0]+' · '+(b[2]==='RUB'?money(b[1]):b[1]+' '+b[2]+' (≈ '+money(b[3])+')'):'—'}
const listing=i=>i.banned?msg('Satışa kapalı'):i.price?money(i.price):msg('Teklif yok')
function ballistics(i){
 const a=i.ammo
 if(!a)return []
 const damage=a.projectileCount>1?a.projectileCount+'×'+a.damage:a.damage
 return [['Penetration',a.penetrationPower],['Damage',damage],['Armor damage',a.armorDamage],['Velocity',a.initialSpeed!=null?a.initialSpeed+' m/s':null]].filter(([,v])=>v!=null)
}
function priceCard(i){
 const u=uses(i),b=i.best
 return {language,mode:modes[mode],name:i.name,flea:listing(i),available:!!i.price,avg:money(i.avg),
  net:i.fee!=null?money(i.price-i.fee):null,fee:money(i.fee),scan:i.scan?time(i.scan):null,
  trader:b?.[0],bid:b?(b[2]==='RUB'?money(b[1]):b[1]+' '+b[2]):'—',rub:b&&b[2]!=='RUB'?money(b[3]):null,
  maps:i.key||i.maps.length?i.maps.join(', ')||msg('Bilinmiyor'):null,ammo:ballistics(i),armor:armorStats(i.armor),
  quests:u.quests.sort((a,b)=>Number(b.state==='active')-Number(a.state==='active')).map(q=>({name:q.name,need:q.need})),
  hide:u.hide}
}
function library(q){
 const statusNames=Object.fromEntries(Object.entries(statuses).map(([k,v])=>[k,msg(v)]))
 const s=norm(search),matches=(q?tasks:items).filter(t=>q?(status==='all'||t.state===status)&&[t.name,t.trader,...t.maps].some(x=>norm(x).includes(s)):[t.name,t.short,t.tr,t.shortTr].some(x=>norm(x).includes(s)))
 const current=matches.find(t=>t.id===(q?questId:itemId))||matches[0]
 let right=''
 if(current){
  const t=current
  if(q){
   questId=t.id
   right=`<div class="between"><h2>${esc(t.name)}</h2>${tag(statusNames[t.state],t.state==='done'?'green':'gold')}</div>
   <p>${esc(t.trader)} · ${msg('Sv.')} ${t.level} · ${esc(t.faction)} · ${esc(t.maps.map(k=>maps[k]||k).join(', ')||msg('Genel'))}</p>
   <div class="row wrap mt tight">${['active','done','idle'].map(k=>btn('status',statusNames[k],'',k===t.state?'on':'',k)).join('')}${btn('status',msg('Loga dön'),'','ghost','auto')}</div><div class="rule"></div>
   <h3>${msg('Görev adımları')}</h3>${objectives(t)}
   <div class="row wrap mt">${t.maps.filter(k=>maps[k]).map(k=>btn('goMap',maps[k],'map','',k)).join('')}</div>`
  }else{
   itemId=t.id
   const u=uses(t)
   right=`<div class="row">${itemIcon(t)}<div><h3>${esc(t.name)}</h3><small>${esc(t.short||'')}</small></div></div>
   <div class="bigprice"><div><small>${msg('Flea · son düşük teklif')}</small><h3 class="gold">${listing(t)}</h3><small>${msg('24 sa.')} · ${money(t.avg)}</small></div><div><small>${msg('En yüksek tüccar')}</small><h3>${esc(best(t))}</h3></div></div>
   ${t.ammo?'<div class="ballistics">'+ballistics(t).map(([k,v])=>`<div><small>`+esc(k)+`</small><strong>`+esc(v)+`</strong></div>`).join('')+`</div>`:''}
   ${t.armor?'<div class="row wrap mt">'+icon('shield')+armorStats(t.armor).map(([label,n])=>'<b class="armorStat">'+esc(label)+' · '+esc(n)+`</b>`).join('')+`</div>`:''}
   <p>${t.fee==null?'':msg('Tahmini net')+' '+money(t.price-t.fee)+' · '+msg('Komisyon')+' '+money(t.fee)}</p><small>${msg('Son tarama')} · ${time(t.scan)}</small>${t.key||t.maps.length?'<p class="green">' +msg('Kullanım haritası')+' · '+esc(t.maps.join(', ')||msg('Bilgi yok'))+`</p>`:''}
   <div class="rule"></div><h3>${msg('Görevler')}</h3>${u.quests.map(q=>`<div class="between line">${esc(q.name)} ${esc(q.need)}${tag(statusNames[q.state],q.state==='active'?'gold':'')}</div>`).join('')||`<p>${msg('Kalan görev ihtiyacı yok.')}</p>`}
   <h3 class="mt">Hideout</h3>${u.hide.map(([h,l,n])=>`<div class="between line">${esc(h)} · ${msg('Sv.')} ${l} × ${n}${btn('built',msg('İnşa edildi'),'check','ghost',JSON.stringify([h,l]))}</div>`).join('')||`<p>${msg('Kalan yükseltme ihtiyacı yok.')}</p>`}`
  }
 }
 return heading(q?msg('Görevler'):msg('Eşya rehberi'),count(matches.length,'sonuç')+' · '+modes[mode],q?select('status',statusNames,status):btn('refresh',busy?msg('Güncelleniyor'):msg('Yenile'),'refresh-cw'))+
 `<div class="split"><div><input id="search" class="full mb" placeholder="${q?msg('Görev, tüccar, harita'):msg('Türkçe veya İngilizce eşya ara')}" value="${esc(search)}"><div class="scroll">${matches.slice(0,q?600:200).map(t=>`<button class="listitem ${t===current?'on':''}" data-c="detail" data-v="${t.id}">${q?'':itemIcon(t)}<div class="space"><div class="cut">${esc(t.name)}</div><small class="cut">${esc(q?t.trader:t.short||'')}</small></div>${q?tag(statusNames[t.state],t.state==='done'?'green':''):money(t.price)}</button>`).join('')}${!q&&matches.length>200?`<p>${msg('İlk 200 sonuç · Aramanı daralt.')}</p>`:''}</div></div>
 <div class="card detail">${right||`<div class="blank">${msg('Eşleşme bulunamadı.')}</div>`}</div></div>`
}
const functions={world:'Dünya haritası',mini:'Minimap aç / kapat',move:'Konumu düzenle / kilitle',floor:'Sonraki kat',zoomIn:'Minimap yakınlaştır',zoomOut:'Minimap uzaklaştır',bigger:'Minimap büyüt',smaller:'Minimap küçült',fade:'Saydamlığı artır',bright:'Saydamlığı azalt',ocr:'Eşya okuma',switch3d:'2D / 3D',center:'Oyuncuya odaklan'}
const ranges={radius:['Görüş yarıçapı',12,240,2,' m'],miniSize:['Boyut',180,520,10,' px'],opacity:['Opaklık',.15,1,.05,''],iconScale:['Simge boyutu',35,100,5,'%']}
function labelValue(k){
 return k==='opacity'?Math.round(cfg[k]*100)+'%':cfg[k]+ranges[k][4]}
function miniControls(){
 return `<div class="mini-controls"><div class="row tight">${btn('action','','zoom-in','space','zoomIn')}${btn('action','','zoom-out','space','zoomOut')}${btn('action',state.editing?msg('Kilitle'):msg('Taşı'),state.editing?'lock':'move','space','move')}</div>
 ${Object.entries(ranges).map(([k,[name,min,max,step]])=>`<div class="between"><small>${msg(name)}</small><b class="gold" data-label="${k}">${labelValue(k)}</b></div>
 <input type="range" aria-label="${msg(name)}" data-range="${k}" min="${min}" max="${max}" step="${step}" value="${cfg[k]}">`).join('')}
 <small>${msg('Taşı ile haritayı sürükle. Kilitle ile tıklamaları oyuna geçir.')}</small></div>`
}

function preferences(){
 return `<div class="dash"><div class="card"><div class="between"><h3>${msg('Tuş atamaları')}</h3>${btn('defaults',msg('Varsayılanlar'),'rotate-ccw','ghost')}</div>
 <small>${msg('Tuşa tıkla ve yeni kombinasyonu bas. Esc iptal eder, Backspace atamayı kaldırır.')}</small>
 ${Object.entries(functions).map(([k,name])=>`<div class="between keyrow"><span>${msg(name)}</span>${btn('bind',binding===k?msg('Tuşa bas…'):esc(cfg.keys[k]||msg('Atanmamış')),'',binding===k?'on':'',k)}</div>`).join('')}
 ${backup?`<p>${msg('Yedek harita kısayolu')} · Ctrl+Shift+M</p>`:''}</div>
 <div class="card"><h3>${msg('Minimap düzeni')}</h3><p>${msg('Mavi ok son konumu ve bakış yönünü gösterir. Konumu güncellemek için oyunda yeni bir EFT ekran görüntüsü al. Yön seçilene kadar elle yerleştirilen konum mavi noktayla gösterilir.')}</p><div class="line">
 ${toggle('exitNames',msg('Minimap çıkış isimleri'))}${toggle('loot',msg('Loot ve stash'))}<p>${msg('Minimapte çıkışlar {0} m veya daha yakındayken görünür. Parlak yeşil oklar listeden okunan çıkışları, açık yeşil çerçeveli oklar olası çıkışları gösterir. Mor stash, sarı kutu ve turkuaz eşya simgeleri olası ganimet noktalarını gösterir.',exitRange)}</p></div><p>${msg('Konum, boyut ve saydamlık kaydedilir. Oyun dışında Taşı ile önizleme açabilirsin.')}</p>${miniControls()}
 <div class="rule"></div><div class="row wrap">${[msg('Sol üst'),msg('Sağ üst'),msg('Sol alt'),msg('Sağ alt')].map((t,i)=>btn('corner',t,'','',i)).join('')}</div>
 <div class="rule"></div><p>${msg('Yakınlaştırma için yarıçapı küçült. Taşıma sırasında fare tekerleğini de kullanabilirsin.')}</p></div></div>`
}
function floorInfo(){
 const {layer,drawing,floor}=state
 if(!drawing)return ''
 const name=floorLabel(drawing.geo.floors[floor])
 if(floor!=='base'&&!drawing.layers[floor])return name+(layer?.detail?' · '+msg('yürüyüş alanı'):' · '+msg('kat çizimi yok'))
 if(layer?.index!=null&&floor==='base')return floorLabel(layer.name)+' · '+(layer.level===0?msg('Zemin'):layer.level<0?msg('Bodrum')+' '+(-layer.level):floorLabel((layer.level+1)+'. kat'))
 return name||msg('Zemin')
}
function floorSelect(){
 return select('floor',{auto:msg('Otomatik'),...Object.fromEntries(Object.entries(state.drawing?.geo.floors||{}).map(([id,name])=>[id,floorLabel(name)]))},manualFloor)
}
function redrawPanel(){
 const y=$('.side')?.scrollTop||0,top=$('main')?.scrollTop||0
 display()
 if($('.side'))$('.side').scrollTop=y
 if($('main'))$('main').scrollTop=top
}
function changeRange(k,value){
 const [_,min,max]=ranges[k]
 cfg[k]=Number(Math.max(min,Math.min(max,value)).toFixed(2))
 const el=$('[data-range="'+k+'"]')
 if(el){el.value=cfg[k];$('[data-label="'+k+'"]').textContent=labelValue(k)}
 save();paint()
}
function set3D(yes){
 if(yes&&!state.drawing?.files){notify(msg('Bu haritada 3D seçeneği yok.'));return}
 if(!yes&&state.preview){state.preview=null;centerMap()}
 cfg.three=yes;save();redrawPanel()
}
window.addEventListener('unavailable',()=>{save();redrawPanel();notify(msg('Bu haritada 3D seçeneği yok.'))})
function action(k){
 if(page==='setup'||binding)return
 switch(k){
 case 'zoomIn':return changeRange('radius',Math.round(cfg.radius*.78))
 case 'zoomOut':return changeRange('radius',Math.round(cfg.radius*1.28))
 case 'bigger':case 'smaller':return changeRange('miniSize',cfg.miniSize+(k==='bigger'?30:-30))
 case 'fade':case 'bright':return changeRange('opacity',cfg.opacity+(k==='fade'?-.1:.1))
 case 'move':
  state.editing=!state.editing
  if(state.editing){cfg.mini=true;save();paint()}
  call('editMini',state.editing)
  if(!state.editing)return
  break
 case 'mini':
  if(state.editing)call('editMini',false)
  cfg.mini=!(cfg.mini&&(state.pos||state.editing||state.waitingMap||state.miniPreview))
  state.miniPreview=cfg.mini&&!state.pos&&!state.waitingMap
  break
 case 'ocr':cfg.ocr=!cfg.ocr;notify(cfg.ocr?msg('Eşya okuma açık'):msg('Eşya okuma kapalı'));break
 case 'switch3d':return set3D(!cfg.three)
 case 'center':state.preview=null;if(state.pos)focus(state.pos);else centerMap();return redrawPanel()
 case 'floor':{
  if(!state.drawing)return
  if(state.preview){
   const {room,level}=state.preview
   return viewRoom(room,(room.g+level+1)%room.lev.length)
  }
  const floors=['auto','base',...state.drawing.geo.layers.map(l=>l.id)]
  manualFloor=floors[(floors.indexOf(manualFloor)+1)%floors.length]
  return recalc()
 }
 default:return
 }
 save();redrawPanel()
}
function capture(e){
 if(!binding)return
 e.preventDefault()
 if(e.repeat||['Control','Shift','Alt','Meta'].includes(e.key))return
 const key=e.code.replace(/^Key|^Digit/,'')
 const spec=[e.ctrlKey&&'Ctrl',e.shiftKey&&'Shift',e.altKey&&'Alt',key].filter(Boolean).join('+')
 if(key!=='Escape'&&key!=='Backspace'){
  if(!/^(F([1-9]|1[0-9]|2[0-4])|[A-Z0-9]|Insert|Home|PageUp|PageDown|Delete|End)$/.test(key)||e.metaKey)return notify(msg('F tuşu, harf, rakam veya gezinme tuşu kullan.'))
  if(spec==='Ctrl+Shift+M'||Object.keys(cfg.keys).some(k=>k!==binding&&cfg.keys[k]===spec))return notify(msg('Bu kombinasyon başka bir işleve atanmış.'))
 }
 if(key!=='Escape')cfg.keys[binding]=key==='Backspace'?'':spec
 binding=null;save();call('binding',false);redrawPanel()
}
function hideoutPanel(){
 const levels=state.hideout,manual=profile().hide
 const found=Object.keys(levels).length
 return `<details class="card hideoutPanel"><summary>Hideout · ${modes[mode]} <small>${found?count(found,'istasyon logdan okundu'):msg('Hideout seviyelerini düzenle')}</small></summary>
 <p>${msg('Her istasyonun mevcut seviyesini seç. Tamamlanan yükseltmeler eşya kartlarından kalkar. Değişiklikler bu mod için otomatik kaydedilir.')}</p>
 <div class="stationGrid">${(data.stations||[]).map(({name,max})=>{
  const logged=levels[name]??0
  const choices={'':levels[name]==null?msg('Sv.')+' 0':'Log · '+msg('Sv.')+' '+logged}
  for(let l=logged+1;l<=max;l++)choices['l'+l]=msg('Sv.')+' '+l
  return `<label>${esc(name)}<select data-station="${esc(name)}">${opts(choices,manual[name]>logged?'l'+manual[name]:'')}</select></label>`
 }).join('')}</div>
 ${btn('resetHide',msg('Elle seçilen seviyeleri sıfırla'),'rotate-ccw','ghost mt')}</details>`
}
function settings(){
 const unmatched=Object.keys(logs.profiles[mode]).filter(id=>!tasks.some(t=>t.id===id))
 return heading(msg('Ayarlar'),msg('Profil, oyun klasörü ve overlay tercihleri'),languagePicker()+btn('edit',msg('Modları düzenle'),'user-cog'))+hideoutPanel()+preferences()+folderBox()+
 `<div class="dash mt"><div class="card"><h3>${msg('Raid takibi')}</h3><div class="line">${toggle('follow',msg('Oturum modunu ve raid haritasını takip et'))}</div><div class="line">${toggle('autoFloor',msg('Konumdan bina katını tahmin et'))}</div>
 <div class="line">${toggle('mini',msg('Raid başlayınca minimapi göster'))}<p>${msg('İlk ölçüme kadar genel harita görünür. Konum için oyunda ekran görüntüsü al.')}</p></div>
 <div class="line">${toggle('readExits',msg('Raid başında çıkışları otomatik oku'))}<p>${msg('Sağ üstteki listeyi ve ilk 20 saniyede aldığın en fazla üç EFT görüntüsündeki çıkışları yerel olarak okur. O + O ile listeyi yeniden tara.')}</p></div>
 <div class="line">${toggle('ocr',msg('Fare altındaki eşya adını oku (RapidOCR)'))}<p>${msg('Yalnızca EscapeFromTarkov ön plandayken imleç çevresini yerel olarak okur. Görüntü kaydedilmez. Bulamazsa Eşyalar bölümünde ara.')}</p></div>
 <div class="between mt"><b>${msg('Ekran görüntüleri')}</b>${btn('shots',msg('Seç'),'folder-open')}</div><p class="path">${esc(cfg.shots||shots)}</p></div>
 <div class="card"><h3>${msg('Veri kapsamı')}</h3><p>${msg('Atadığın tuşla haritayı açıp kapat. Kenarlıksız pencere modunu kullan. Steam ekran görüntüsü kısayolu çakışırsa Steam’den değiştir.')}</p><p>${msg('Konum ve yön EFT ekran görüntüsünün dosya adından alınır. Haritada ikisini de elle belirleyebilirsin. Loot noktaları olası doğuşlardır. Çıkış koşullarını oyundan kontrol et.')}</p>
 <div class="rule"></div><details><summary>${count(unmatched.length,'eşleşmeyen görev')} · ${count(logs.skipped,'atlanan kayıt')}</summary><p class="path">${unmatched.map(id=>id+' · '+msg(statuses[logs.profiles[mode][id].state])).join('<br>')}</p></details>
 <p>Tarkov.dev · Caleb Hnatiw · Tarkov Guide</p></div></div>`
}
function locations(id){
 const goal=state.goals.find(g=>g.id===id)
 if(!goal||goal.points.length<2)return ''
 return '<small style="color:#59e0e5">'+count(goal.points.length,'olası konum')+(goal.points.some(p=>p.spawn)?' · '+count(goal.count,'eşya'):'')+`</small>`+btn('seeGoal',msg('Konumları göster'),'locate','ghost full',id)
}
function viewRoom(room,i){
 if(!room){state.preview=null;centerMap()}
 else state.preview=roomLayer(room,i??room.g)
 redrawPanel()
}
function roomControls(){
 if(!cfg.three||!state.area?.rooms?.length)return ''
 const list=state.area.rooms.filter(b=>b.lev.length).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
 const b=state.preview?.room
 const choices={'':msg('Dış görünüm'),...Object.fromEntries(list.map(r=>['r'+r.index,floorLabel(r.name)]))}
 const titles=b?Object.fromEntries(b.lev.map((_,i)=>['l'+i,i<b.g?msg('Bodrum')+' '+(b.g-i):floorLabel((i-b.g+1)+'. kat')])):{}
 return `<div class="line"><small>${msg('3D bina içi')}</small>`+select('room',choices,b?'r'+b.index:'')+
  (b?select('roomFloor',titles,'l'+(state.preview.level+b.g))+btn('fit',msg('Dış görünüme dön'),'maximize','full mt'):'')+`</div>`
}
let routeKey=''
function refreshRoute(){
 const points=[state.pos,...state.markers].filter(Boolean).map(({x,y,z})=>({x,y,z}))
 const key=JSON.stringify([map,!!cfg.routes[map],points])
 if(key===routeKey)return
 routeKey=key
 state.route=[]
 state.routing=false
 if(!cfg.routes[map]||points.length<2)return
 state.route=points.slice(1).map((b,i)=>({path:[points[i],b],direct:true}))
 if(map==='terminal')return
 state.routing=true
 call('geo',map,'route',[points]).then(legs=>{
  if(routeKey===key&&legs)state.route=legs
 }).catch(()=>{}).finally(()=>{
  if(routeKey!==key)return
  state.routing=false
  if(page==='map')redrawPanel()
  else paint()
 })
}
function routePanel(){
 if(!cfg.routes[map])return ''
 const legs=state.route||[]
 const length=legs.reduce((sum,{path})=>sum+path.slice(1).reduce((v,p,i)=>v+dist(p,path[i]),0),0)
 return `<div class="line"><b class="gold">${msg('Rota')} · ${count(state.markers.length,'işaret')}${state.routing?' · '+msg('Hesaplanıyor…'):legs.length?' · ≈ '+Math.round(length)+' m':''}</b>
 <p>${msg(state.pos?'Son konumdan başlayarak tıklama sırasını izler. Sağ tıkla sil.':'İlk işaretten başlayarak tıklama sırasını izler. Sağ tıkla sil.')}</p>
 ${!state.routing&&legs.some(l=>l.direct)?`<p class="gold">${msg('Kesik çizgi kuş uçuşu mesafeyi gösterir.')}</p>`:''}
 ${state.markers.length?btn('nextPin',msg('İlkini kaldır'),'check','ghost')+btn('undo',msg('Sonuncuyu kaldır'),'undo-2','ghost'):''}</div>`
}
function world(){
 const a=state.area
 const layer=state.layer
 return `<div class="tabs">${select('map',maps,map)}${['2D','3D'].map((n,i)=>btn('dim',n,'',!!i===!!cfg.three?'on':'',n)).join('')}<div class="space"></div>
 ${tool==='heading'?`<small class="gold">${msg('Baktığın yöne tıkla')}</small>`:''}${btn('tool',msg('Konum'),'navigation',tool==='pos'?'on':'','pos')}${btn('tool',msg('İşaret'),'map-pin',tool==='pin'?'on':'','pin')}${btn('route',msg('Rota'),'route',cfg.routes[map]?'on':'')}${btn('worldZoom','','plus','','1.35')}${btn('worldZoom','','minus','','0.74')}${btn('center','','locate-fixed')}${btn('fit','','maximize')}</div>
 <div class="mapbody"><div class="plot"><canvas id="world"></canvas><div id="goalTip" role="tooltip" hidden></div></div><div class="side">
 <div class="eyebrow">${msg('NAVİGASYON')}</div>${map==='terminal'?`<p class="gold">${msg('Yalnızca 2D · Çıkış ve yürüyüş ağı bulunmuyor.')}</p>`:''}<h3>${maps[map]}</h3><p>${esc(state.locText||msg('Konum bekleniyor'))}</p>
 ${cfg.three&&!state.preview?`<p>${msg('Sağ tuşla sürükleyerek haritayı döndür ve eğimi değiştir.')}</p>`:''}
 ${cfg.three&&!state.preview&&map!=='factory'&&map!=='labs'?btn('trees',msg('Ağaçlar ve çalılar'),'trees',cfg.trees===false?'ghost full':'on full'):''}
 ${roomControls()}
 ${state.preview?'':`<div class="line"><small>${msg('Kat seçimi')}</small>`+floorSelect()+'<p>'+esc(floorInfo())+`</p></div>`}
 ${state.pos?'<p class="green" id="nearest">'+esc(state.nearest)+`</p>`:`<p>${msg('Konumunu güncellemek için oyunda ekran görüntüsü al. Elle seçim için Konum ile yerini ve yönünü işaretle.')}</p>`}
 ${routePanel()}
 ${state.flares.length&&cfg.flareZones?`<div class="line"><b class="green">▧ Flare</b> · <b class="gold">┅ Sniper</b><p>${msg('Yeşil alan çıkış bölgesi, kesik sarı çizgi Sniper sınırıdır. Flare kullanacağın yeri oyundaki bildirimden doğrula.')}</p></div>`:''}
 ${exitPanel()}
 ${transitPanel()}
 <div class="line"><small>${msg('PMC doğuşu')}</small>${select('spawn',{'':msg('Başlangıç seç…'),...Object.fromEntries((a?.spawns||[]).map((p,i)=>['s'+i,'PMC '+(i+1)+' · '+Math.round(-p.x)+', '+Math.round(p.z)]))},'')}
 ${state.pos?btn('tool',msg('Yönü belirle'),'compass',tool==='heading'?'on full mt':'full mt','heading')+btn('clearPos',msg('Konumu kaldır'),'x','ghost full'):''}</div>
 <details open><summary>Minimap</summary>${miniControls()}</details>
 <details open><summary>${msg('Aktif görevler')} · ${new Set(state.goals.map(g=>g.quest)).size}</summary>
 ${state.goals.map(o=>`<div class="line"><div>${esc(o.name)}</div>${locations(o.id)||btn('seeGoal',msg('Haritada göster'),'locate','ghost full',o.id)}${btn('objective',msg('Tamamla'),'check','ghost',o.id)}</div>`).join('')||`<p>${msg('Bu haritada konumlu aktif görev yok.')}</p>`}
 </details><details open><summary>${msg('Katmanlar')}</summary>${toggle('mini','Minimap')}${toggle('exitNames',msg('Çıkış isimleri'))}${toggle('transits','Transit')}${state.flares.length?toggle('flareZones','Flare / Sniper'):''}${state.mines.length?toggle('mines','3D · '+msg('Mayın bölgesi')):''}${toggle('loot',msg('Loot ve stash'))}${toggle('locks',msg('Kilitli kapılar'))}${toggle('stairs',msg('Merdivenler'))}${toggle('spawn',msg('PMC doğuşları'))}${toggle('autoFloor',msg('Otomatik kat'))}
</details>
 ${btn('undo',msg('Son işareti kaldır'),'undo-2','full mt')}</div></div>
 <div class="foot"><b class="gold">${msg('! Görev')}</b><b style="color:#59e0e5">${msg('◇ Olası konum')}</b><b class="green">${msg('↗ Çıkış')}</b><b style="color:#ff984f">⇄ Transit</b>${cfg.three&&cfg.mines&&state.mines.length?'<b style="color:#ff6971">▨ '+msg('Mayın bölgesi')+'</b><b style="color:#ffaf58">▨ '+msg('Yol üzerinde mayın riski')+'</b>':''}<b style="color:#76d9ff">${msg('K Kilit')}</b><b style="color:#d9a7ff">■ Stash</b><span style="color:#56eeea">• Loot</span><span style="color:#ffcd70">${msg('□ Kutu')}</span><span>${msg('↑ ↓ Merdiven')}</span><span>${msg('Sürükle · Tekerlekle yakınlaş · Sağ tıkla sil')}</span></div>`
}
function display(){
 if(page==='setup'){profileEdit??=structuredClone(cfg.profiles);app.innerHTML=setup()}
 else{
 const content=({home,items:()=>library(false),quests:()=>library(true),settings,map:world})[page]()
 app.innerHTML=sidebar()+'<main class="'+(page==='map'?'mapPage':'')+'">'+content+`</main>`
 }
 window.lucide.createIcons()
 paint()
}
function paint(){
 if(page==='home')preview()
 const raid=logs.raid
 state.waitingMap=page!=='setup'&&raid?.map===map&&raid.mode===mode&&profile()?.enabled?maps[map]:null
 if(state.pos||state.waitingMap||!cfg.mini)state.miniPreview=false
 if(page==='map'||state.pos||state.editing||state.waitingMap||state.miniPreview)chart(state,clickMap)
 else call('mini',null)
}
let revision=0
function locateFloor(building){
 const {drawing,pos:p}=state
 if(!drawing)return
 const geo=drawing.geo
 const auto=manualFloor==='auto'&&cfg.autoFloor
 const floor=manualFloor!=='auto'?manualFloor:auto?floorAt(geo,p,state.floor):floorAt(geo,null)
 state.building=auto&&building?building:null
 state.floor=floor
 const overview=cfg.three&&!p&&manualFloor==='auto'
 state.layer=!overview&&(floor!=='base'||(auto&&building)||manualFloor==='base')?floorRange(geo,floor,p,auto?building:null):null
}
function quickPaint(){
 const p=state.pos
 const known=exitList(),verified=availableExits()?.length
 state.exitVerified=!!verified
 state.miniExits=known
 state.visibleExits=logs.raid?.map===map&&logs.raid.mode===mode&&cfg.readExits&&!verified?[]:known
 const near=p&&verified?[...known].sort((a,b)=>dist(a,p)-dist(b,p))[0]:null
 state.nearest=near?'↗ '+near.name+' · '+Math.round(dist(p,near))+' m':readFailed?msg('Çıkış okunamadı · O + O'):cfg.readExits?msg('Çıkış listesi bekleniyor'):msg('Çıkış okuma kapalı')
 const source=p?.time?msg('Ölçüm')+' '+new Date(p.time).toLocaleTimeString(locale)+(p.manualAt?' · '+msg('Yön elle'):''):msg('Elle')
 state.locText=p?[source,maps[map],floorInfo()].join(' · '):''
 paint()
}
async function recalc(){
 if(!state.area||!state.drawing)return
 const id=++revision
 update();refreshRoute()
 const p=state.pos,a=state.area
 locateFloor(null)
 if(p&&state.land)quickPaint()
 const building=cfg.autoFloor&&p?await call('geo',map,'floor',[p]):null
 if(id!==revision)return
 locateFloor(building)
 if(!state.land){
  const land=await call('geo',map,'terrain',[null])
  if(id!==revision)return
  state.land=land
 }
 quickPaint()
 if(page==='map'){
  const y=$('.side')?.scrollTop||0
  display();if($('.side'))$('.side').scrollTop=y
 }
}
async function loadMap(k){
 clearTimeout(timer);$('#toast').className='';$('#toast').textContent=''
 if(!Object.hasOwn(maps,k)){notify(msg('Bu bölge için harita yok.'));return}
 const seq=++mapLoad;revision++;tool='pin';map=cfg.map=k;resetChart();manualFloor='auto'
 Object.assign(state,{preview:null,area:null,drawing:null,pos:null,land:null,layer:null,nearest:'',locText:'',floor:null})
 call('mini',null);update()
 if(page==='map')display()
 const [area,drawing]=await Promise.all([call('geo',map,'summary',[]),loadDrawing(map)])
 if(seq!==mapLoad)return
 state.drawing=drawing;state.area=area
 if(!drawing.files&&cfg.three){cfg.three=false;notify(msg('Bu haritada 3D seçeneği yok.'))}
 await recalc()
}
async function clickMap(p,remove){
 if(remove){
  const closest=[...state.markers].sort((a,b)=>dist(p,a)-dist(p,b))[0]
  if(closest&&dist(closest,p)<25)state.markers.splice(state.markers.indexOf(closest),1)
 }else if(tool==='pos'){state.pos=p;tool='heading';await recalc();return}
 else if(tool==='heading'&&state.pos){state.pos.angle=Math.atan2(p.x-state.pos.x,p.z-state.pos.z);state.pos.manualAt=Date.now();tool='pin';await recalc();return}
 else state.markers.push(p)
 save();refreshRoute();redrawPanel()
}
async function goto(k){
 if(!pages[k])return
 page=k;search='';display()
}
async function switchMode(k){
 if(!cfg.profiles[k]?.enabled)return
 mode=cfg.mode=k;search='';questId=itemId=null
 await catalog();await loadMap(map);save();display()
}
async function checkRaid(){
 if(page==='setup')return
 const r=logs.raid
 if((raidId||null)!==(r?.time||null)){raidExits=null;readFailed=false;tool='pin';state.pos=null}
 if(!r){if(raidId||state.pos?.time){raidId=null;state.pos=null;await recalc()}return}
 if(raidId===r.time)return
 raidId=r.time
 if(!cfg.follow||!cfg.profiles[r.mode]?.enabled)return
 if(mode!==r.mode)await switchMode(r.mode)
 if(!maps[r.map]){state.pos=null;await recalc();notify(msg('Raid haritası desteklenmiyor'));return}
 await loadMap(r.map);save();display()
}
function level(k,value){
 const n=Math.max(1,Math.min(79,Math.round(+value)||1))
 profileEdit[k].level=n
 document.querySelectorAll('[data-level="'+k+'"]').forEach(el=>el.value=n)
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-c]');if(!el)return
 const {c,v}=el.dataset,k=el.closest('[data-mode]')?.dataset.mode
 if(binding&&c!=='bind'){binding=null;call('binding',false)}
 switch(c){
 case 'miniwin':case 'max':case 'close':return call(c)
 case 'page':return goto(v)
 case 'edit':lastPage='settings';page='setup';profileEdit=null;break
 case 'finish':{
  const list=Object.keys(modes).filter(k=>profileEdit[k].enabled)
  if(!list.length)return notify(msg('En az bir mod seç.'))
  cfg.profiles=profileEdit;profileEdit=null;page='home';remember()
  await switchMode(list.includes(mode)?mode:list[0]);call('ready');return
 }
 case 'side':profileEdit[k].faction=v;profileEdit[k].enabled=true;break
 case 'step':level(k,profileEdit[k].level+Number(v));return
 case 'auto':case 'browse':case 'shots':{
  const dir=c==='auto'?await call('auto'):await call('pick',c)
  if(dir==null)return
  if(c==='shots')cfg.shots=dir
  else{cfg.folder=dir;logs=(await call('boot')).logs}
  if(page!=='setup')save();break
 }
 case 'refresh':return call('refresh',mode)
 case 'source':return call('source',v)
 case 'copy':await call('copy',v);return notify(msg('Kod kopyalandı'))
 case 'codes':showCodes=!showCodes;break
 case 'item':itemId=v;return goto('items')
 case 'detail':{
  const scroll=$('.scroll').scrollTop
  if(page==='items')itemId=v;else questId=v
  display();$('.scroll').scrollTop=scroll;return
 }
 case 'built':{const [name,l]=JSON.parse(v);profile().hide[name]=l;save();break}
 case 'resetHide':profile().hide={};save();display();$('.hideoutPanel').open=true;notify(msg('Elle seçilen seviyeler sıfırlandı'));return
 case 'status':
  if(v==='auto')delete profile().manual[questId]
  else profile().manual[questId]={state:v,time:Date.now()}
  save();update();await recalc();break
 case 'showTransit':case 'showExit':{
  const target=c==='showTransit'?state.transits[Number(v)]:exitList().find(e=>e.name===v)
  if(target){state.preview=null;focus(target);redrawPanel()}
  return
 }
 case 'goMap':case 'choose':if(c==='goMap')page='map';if(v!==map)await loadMap(v);save();break
 case 'dim':return set3D(v==='3D')
 case 'trees':cfg.trees=cfg.trees===false;save();return redrawPanel()
 case 'action':return action(v)
 case 'worldZoom':return $('#world')?.zoom?.(+v)
 case 'corner':{
  const n=+v;cfg.miniAt=null;cfg.corner=n;save();paint();notify(msg('Minimap konumu kaydedildi.'));return
 }
 case 'bind':binding=v;call('binding',true);return redrawPanel()
 case 'defaults':cfg.keys={...defaults};binding=null;save();call('binding',false);return redrawPanel()
 case 'tool':tool=v;break
 case 'fit':return viewRoom(null)
 case 'center':state.preview=null;if(state.pos)focus(state.pos);else centerMap();return redrawPanel()
 case 'route':cfg.routes[map]=!cfg.routes[map];tool='pin';save();refreshRoute();return redrawPanel()
 case 'nextPin':case 'undo':
  if(c==='undo')state.markers.pop()
  else state.markers.shift()
  save();refreshRoute();return redrawPanel()
 case 'clearPos':tool='pin';state.pos=null;centerMap();return recalc()
 case 'seeGoal':{
  const goal=state.goals.find(o=>o.id===v)
  if(goal){
   state.preview=cfg.three?commonFloor(state.area.rooms||[],goal.points):null
   if(!state.preview)focusGoal(goal.points)
   redrawPanel()
  }
  return
 }
 case 'objective':profile().objectives[v]=true;save();return recalc()
 }
 display()
})
document.addEventListener('input',e=>{
 const t=e.target
 if(t.dataset.range)return changeRange(t.dataset.range,+t.value)
 if(t.dataset.level&&t.type==='range')level(t.dataset.level,t.value)
 if(t.id==='search'){
  const i=t.selectionStart;search=t.value;display();$('#search').focus();$('#search').setSelectionRange(i,i)
 }
})
document.addEventListener('change',async e=>{
 const t=e.target,{level:k,enable,set,obj}=t.dataset
 if(t.dataset.station){
  if(t.value)profile().hide[t.dataset.station]=Number(t.value.slice(1))
  else delete profile().hide[t.dataset.station]
  save();return
 }
 if(k)return level(k,t.value)
 if(enable){profileEdit[enable].enabled=t.checked;return display()}
 if(set){if(set==='readExits'&&!t.checked){raidExits=null;readFailed=false}if(set==='autoFloor')manualFloor='auto';cfg[set]=t.checked;save();await recalc();return}
 if(obj){profile().objectives[obj]=t.checked;save();await recalc();return}
 switch(t.id){
 case 'language':{
  cfg.language=setLanguage(t.value)
  if(page!=='setup'||lastPage==='settings')await save()
  update()
  if(state.drawing)quickPaint()
  return redrawPanel()
 }
 case 'room':return viewRoom(t.value?state.area.rooms[Number(t.value.slice(1))]:null)
 case 'roomFloor':return viewRoom(state.preview.room,+t.value.slice(1))
 case 'floor':if(state.preview){state.preview=null;centerMap()}manualFloor=t.value;if(manualFloor==='auto'){cfg.autoFloor=true;save()}return recalc()
 case 'mode':return switchMode(t.value)
 case 'map':await loadMap(t.value);save();break
 case 'status':status=t.value;break
 case 'spawn':if(t.value){state.pos={...state.area.spawns[+t.value.slice(1)]};tool='heading';await recalc()}break
 case 'radius':cfg.radius=Number(t.value);save();break
 default:return
 }
 display()
})
let queue=Promise.resolve(),back='home'
api.on((ev,d)=>{
 if(ev==='minimized'){
  if(!d&&page==='map')redrawPanel()
  return
 }
 if(ev==='action'){
  if(document.hasFocus()&&document.activeElement?.matches('input[type=number],#search'))return
  return action(d)
 }
 if(ev==='keyReady'){keyReady=true;return}
 if(ev==='position'){state.editing=false;cfg.miniAt=d;save();redrawPanel();return}
 if(ev==='itemFound'){
  const i=d.mode===mode&&items?.find(i=>i.id===d.id)
  if(i&&cfg.ocr)call('tip',priceCard(i),d.token)
  return
 }
 if(ev==='map'&&page!=='setup'){back=page;return goto('map')}
 if(ev==='back'&&page!=='setup')return goto(back)
 queue=queue.then(async()=>{
  switch(ev){
  case 'logs':{
   const changed=logs.modeSince!==d.modeSince
   logs=d
   if(page!=='setup'){
    remember()
    if(changed&&cfg.follow&&!d.raid&&mode!==d.mode&&cfg.profiles[d.mode]?.enabled)await switchMode(d.mode)
   }
   update();await checkRaid();await recalc();if(page!=='setup')display();break
  }
  case 'exits':if(d.raid===logs.raid?.time&&d.map===logs.raid.map&&mode===logs.raid.mode){
   const before=raidExits?.length||0
   if(d.names.length)raidExits=[...new Set([...(raidExits||[]),...d.names])]
   readFailed=!raidExits?.length
   if(before&&before===raidExits.length)break
   await recalc();if(page==='home')display()
  }break
  case 'shot':if(logs.raid?.time===d.raid&&logs.raid.mode===mode&&page!=='setup'){
   if(d.map!==map&&cfg.follow&&maps[d.map]){await loadMap(d.map);save();display()}
   if(map!==d.map)break
   if(state.pos?.raid!==d.raid&&state.preview){state.preview=null;centerMap()}
   tool='pin';state.pos=d;recalc().catch(e=>notify(e.message))}break
  case 'refresh':if(mode===d){data=await call('data',mode);update();await recalc();if(page!=='setup')display()}break
  case 'notice':notify(d);break
  case 'busy':busy=d;if(page==='home')display();break
  }
 }).catch(err=>notify(err.message))
})
window.onblur=()=>{if(binding){binding=null;call('binding',false);redrawPanel()}}
window.onkeydown=e=>{if(binding)return capture(e);if(e.key==='Escape')call('escape')}
window.onresize=()=>requestAnimationFrame(paint)
window.addEventListener('unhandledrejection',e=>notify(e.reason?.message||msg('İşlem tamamlanamadı')))
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.style.visibility='hidden'},true)
await catalog()
display()
await loadMap(map)
if(page!=='setup'){remember();await checkRaid();call('ready')}
document.body.dataset.ready='yes'
