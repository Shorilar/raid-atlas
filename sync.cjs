const fs=require('node:fs'),path=require('node:path')
const {maps}=require('./atlas.cjs')
const savedSpawns=require('./data/quest-locations.json')
// Some feeds only list one of the possible spawns for a quest item.
function restoreSpawns(objective){
 const saved=savedSpawns[objective.id]
 if(!saved||objective.type!=='findQuestItem')return
 for(const p of saved){
  if(!objective.maps.includes(p.map))continue
  if(!objective.points.some(q=>q.map===p.map&&Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<.05))objective.points.push(p)
 }
}
const modes={pve:'PvE',regular:'PvP','pvp-season':'PvP Season'}
const dest=k=>path.join(__dirname,'data',k+'.json')
const promo='https://tarkov.aquapado.com/guide/en/promo/'
function save(k,obj){
 const file=dest(k)
 fs.writeFileSync(file+'.part',JSON.stringify(obj));fs.renameSync(file+'.part',file)
}
async function read(url){
 let error
 for(let i=0;i<3;i++)try{
   const r=await fetch(url,{signal:AbortSignal.timeout(40000)})
   if(!r.ok)throw Error(r.status+' '+url)
   return await r.text()
 }catch(e){error=e}
 throw error
}
async function codes(){
 const $=require('cheerio').load(await read(promo))
 const list=[...new Set($('input[data-code]').map((i,e)=>e.attribs['data-code']).get().filter(s=>/^[a-z0-9_-]{3,90}$/i.test(s)))]
 if(!list.length&&!$('title').text().includes('Promo Codes'))throw Error('Promo kaynağı okunamadı')
 save('codes',{list,date:$('title').text().match(/\d{4}-\d\d-\d\d/)?.[0]||new Date().toISOString().slice(0,10)})
}
const alias={'streets-of-tarkov':'streets','the-lab':'labs','the-lab-dark':'labs','night-factory':'factory','ground-zero':'groundzero','ground-zero-21':'groundzero','ground-zero-tutorial':'groundzero'}
const unique=a=>[...new Set(a.filter(Boolean))]
function stationInfo(hideout,names){
 return Object.values(hideout).map(h=>({
  id:h.id,type:h.areaType,name:names[h.name]||h.normalizedName,max:Math.max(...h.levels.map(l=>l.level))
 })).sort((a,b)=>a.name.localeCompare(b.name,'en'))
}
function armorInfo(item,items={}){
 const base=items[item.properties?.baseItem]||item
 const p=base.properties
 if(!Number.isInteger(p?.class)||p.class<1)return
 if(base.types?.includes('armorPlate'))return {level:p.class,plate:true}
 const slots=p.armorSlots||[]
 if(!slots.some(s=>s.allowedPlates?.length))return {level:p.class}
 // Replaceable plates can be missing in the player's actual inventory.
 const soft=unique(slots.map(s=>s.class)).sort((a,b)=>a-b)
 return {level:p.class,carrier:true,soft}
}
function mapLayers(m,en,regions){
 const point=({x,y,z})=>({x:-x,y,z})
 const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite)
 const transits=(m.transits||[]).filter(t=>valid(t.position)).map(t=>{
  const target=regions[t.map]
  const description=en[t.description]
  const name=description&&description!==t.description&&!/_DESC$/i.test(description)?
   description:('Transit to '+(en[target?.name]||target?.normalizedName||'…'))
  return {...point(t.position),name}
 })
 const hasOutline=h=>h.outline?.length>=3&&h.outline.every(valid)
 const mines=(m.hazards||[]).filter(h=>h.hazardType==='minefield'&&hasOutline(h))
  .map(h=>h.outline.map(point))
 // Extract volumes, flare launch areas and sniper triggers are distinct.
 // The feed only supplies the first and last. Never infer a firing line
 // from an icon's position, or include the Old Gas Station signal light.
 const ring=o=>[o.outline.map(p=>[p.x,p.z])]
 const snipers=(m.hazards||[]).filter(h=>h.hazardType==='sniper'&&hasOutline(h))
 const flares=(m.extracts||[]).filter(e=>hasOutline(e)&&/\(Flare\)$/i.test(en[e.name]||e.name))
  .map(e=>({
   name:en[e.name]||e.name,
   extraction:e.outline.map(p=>({...point(p),y:e.position.y})),
   sniper:snipers.filter(h=>require('polygon-clipping').intersection(ring(e),ring(h)).length)
    .map(h=>h.outline.map(p=>({...point(p),y:e.position.y})))
  }))
 return {transits,mines,flares}
}
async function sync(mode,local=false){
 if(!Object.hasOwn(modes,mode)) throw Error('Mod tanımsız')
 const files='tasks tasks_en tasks_tr maps maps_en maps_tr hideout hideout_en items items_en items_tr traders traders_en'.split(' ')
 const data={}
 for(let i=0;i<files.length;i+=5)await Promise.all(files.slice(i,i+5).map(async k=>{
  const text=local?fs.readFileSync('cache/'+k,'utf8'):await read('https://json.tarkov.dev/'+mode+'/'+k)
  data[k]=JSON.parse(text).data
 }))
 const exits={},layers={},ids={},keys={},needs={},hide={}
 const add=(obj,id,x)=>{if(id)(obj[id]??=[]).push(x)}
 for(const m of Object.values(data.maps.maps)){
  const map=ids[m.id]=alias[m.normalizedName]||m.normalizedName
  if(Object.hasOwn(maps,map)&&!exits[map]&&!/night-|dark|tutorial|ground-zero-21/.test(m.normalizedName)){
   exits[map]=require('./exits.cjs').prepareExits(map,m,data.maps_en,data.maps_tr)
   layers[map]=mapLayers(m,data.maps_en,data.maps.maps)
  }
  for(const l of m.locks||[])add(keys,l.key,maps[map]||map)
  for(const id of m.accessKeys||[])add(keys,id,maps[map]||map)
 }
 for(const h of Object.values(data.hideout))for(const l of h.levels)for(const a of l.itemRequirements||[])add(hide,a.item,[data.hideout_en[h.name]||h.normalizedName,l.level,a.count])
 const trader=id=>data.traders_en[data.traders[id]?.name]||data.traders[id]?.normalizedName||'—'
 const tasks=Object.values(data.tasks.tasks).map(t=>{
  const objectives=t.objectives.map(o=>{
   const points=[]
   function addPoint(mid,p,spawn=false){
    if(p&&ids[mid]&&Number.isFinite(p.x)&&!points.some(a=>a.map===ids[mid]&&Math.hypot(a.x+p.x,a.y-p.y,a.z-p.z)<.05))points.push({map:ids[mid],x:-p.x,y:p.y,z:p.z,spawn})
   }
   for(const zone of o.zones||[])addPoint(zone.map,zone.position)
   for(const loc of o.possibleLocations||[])for(const p of loc.positions||[])addPoint(loc.map,p,true)
   const bring=unique([o.markerItem,...(o.type==='plantItem'?o.items||[]:[]),...o.useAny||[],...o.usingWeapon||[]])
   if(o.type!=="sellItem"||o.items?.length===1)for(const id of unique([...o.items||[],...bring]))add(needs,id,t.id)
   return {id:o.id,text:data.tasks_tr[o.description]||data.tasks_en[o.description]||o.type,en:data.tasks_en[o.description],optional:o.optional,points,bring,items:o.items,count:o.count||1,
    maps:unique([...o.maps||[]].map(k=>ids[k]).concat(points.map(p=>p.map))),type:o.type}
  })
  const req=(t.neededKeys||[]).map(s=>({map:ids[s.map],keys:s.keys||[]}))
  for(const k of req)for(const id of k.keys)add(needs,id,t.id)
  objectives.forEach(restoreSpawns)
  return {id:t.id,name:data.tasks_en[t.name]||t.normalizedName,trader:trader(t.trader),level:t.minPlayerLevel||1,faction:t.factionName,
   maps:unique([ids[t.map],...objectives.flatMap(o=>o.maps)]),req,objectives}
 })
 const items=Object.values(data.items.items).map(i=>{
  const b=(i.sellToTrader||[]).filter(o=>o.priceRUB>0&&['RUB','USD','EUR'].includes(o.currency)).sort((x,y)=>y.priceRUB-x.priceRUB)[0]
  const key=/key/i.test(i.properties?.propertiesType||'')||i.types?.includes('keys')
  return {id:i.id,name:data.items_en[i.name]||i.normalizedName,tr:data.items_tr[i.name],short:data.items_en[i.shortName],
   ...priceInfo(i,data.items.fleaMarket),shortTr:data.items_tr[i.shortName],scan:i.lastScan,best:b&&[trader(b.trader),b.price,b.currency,b.priceRUB],
   ammo:ammoInfo(i),armor:armorInfo(i,data.items.items),key,maps:unique(keys[i.id]||[]),quests:unique(needs[i.id]||[]),hide:hide[i.id]||[]}
 })
 if(items.length<100||tasks.length<50)throw Error('Eksik veri')
 if(mode==='pve'){
  const t=Object.values(data.maps.maps).find(m=>m.normalizedName==='terminal')
  const point=({position:p})=>({...p,x:-p.x})
  if(t)save('terminal',{spawns:t.spawns.filter(s=>s.sides.includes('pmc')&&s.categories.includes('player')).map(point),
   locks:t.locks.map(l=>({...point(l),name:items.find(i=>i.id===l.key)?.name||'Kilit'})),places:[],stairs:[],loot:[],exits:[]})
 }
 save(mode,{tasks,items,exits,layers,stations:stationInfo(data.hideout,data.hideout_en),updated:new Date().toISOString()})
 console.log(mode,items.length,tasks.length)
}
function ammoInfo({properties:p}){
 if(p?.propertiesType!=='ItemPropertiesAmmo'||!Number.isFinite(p.penetrationPower))return
 const {penetrationPower,damage,armorDamage,initialSpeed,projectileCount}=p
 return {penetrationPower,damage,armorDamage,initialSpeed,projectileCount}
}
function priceInfo(i,market={}){
 const banned=i.types?.includes('noFlea')||market.enabled===false
 const price=banned||i.lastOfferCount===0?0:i.lastLowPrice||0,avg=i.avg24hPrice||0
 const base=i.basePrice,ti=market.sellOfferFeeRate,tr=market.sellRequirementFeeRate
 let fee=null
 if(price>0&&base>0&&ti!=null&&tr!=null){
  const log=Math.log10(base/price)
  const exp=v=>4**(v>0?v**1.08:v)
  fee=Math.round(base*ti*exp(log)+price*tr*exp(-log))
 }
 return {price,avg,fee,banned,offers:i.lastOfferCount}
}
module.exports={priceInfo,ammoInfo,armorInfo,stationInfo,sync,codes,promo,modes,dest,restoreSpawns,mapLayers}
if(require.main===module)(async()=>{
 await codes().catch(e=>console.error(e.message))
 for(const m of process.argv.length>2?process.argv.slice(2):Object.keys(modes))await sync(m).catch(e=>{console.error(e);process.exitCode=1})
})()
