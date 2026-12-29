const fs=require('node:fs'),path=require('node:path')
const sessions={pve:'pve',regular:'regular',pvp:'regular',pvpseason:'pvp-season'}
// EFT uses unpadded hours, e.g. log_2026.12.29_4-42-47 precedes _14-39-22.
const bySession=new Intl.Collator('en',{numeric:true}).compare
function locate(base){
 if(!base)return
 for(const name of ['Logs','build/Logs','EFT/Logs','Escape from Tarkov/build/Logs','Escape from Tarkov/Logs','']){
  const p=path.resolve(base,name)
  try{if(fs.existsSync(p)&&fs.statSync(p).isDirectory()&&(path.basename(p).toLowerCase()==='logs'||fs.readdirSync(p).some(x=>/^log_20/.test(x))))return p}catch{}
 }
}
function discover(preferred){
 const bases=[preferred]
 for(const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ'){
  const root=letter+':\\'
  if(!fs.existsSync(root))continue
  for(const dir of ['SteamLibrary','Program Files (x86)\\Steam','Steam']){
    const base=path.join(root,dir,'steamapps')
    bases.push(path.join(base,'common'))
    try{for(const m of fs.readFileSync(path.join(base,'libraryfolders.vdf'),'utf8').matchAll(/"path"\s+"([^"]+)"/g))bases.push(path.join(m[1],'steamapps','common'))}catch{}
  }
  for(const d of ['Battlestate Games','Battlestate Games/EFT','Games/EFT','EFT','Games/Escape from Tarkov','Escape from Tarkov'])bases.push(path.join(root,d))
 }
 const manual=locate(preferred)
 if(manual)return manual
 let newest='',last=''
 for(const dir of new Set(bases)){
  const found=locate(dir);if(!found)continue
  try{
   const stamp=fs.readdirSync(found).filter(s=>/^log_20/.test(s)).sort(bySession).pop()||''
   if(!newest||bySession(stamp,last)>0){last=stamp;newest=found}
  }catch{}
 }
 return newest
}
function scene(name){
 const k=name.toLowerCase().replace(/_preset$/,'')
 if(k.startsWith('sandbox'))return 'groundzero'
 if(k.startsWith('factory'))return 'factory'
 if(k.startsWith('laboratory'))return 'labs'
 return ({shopping_mall:'interchange',rezerv_base:'reserve',city:'streets',bigmap:'customs'})[k]||k
}
// The areas endpoint lists available upgrades. Stack traces lack station IDs.
// Only use levels in a profile or an explicit completion record.
function hideoutEvents(text,events){
 if(!/"(?:Hideout|HideoutUpgradeComplete|HideoutAreaUpgraded|areaType)"/i.test(text))return
 for(const block of text.split(/(?=^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)/m)){
  if(!/hideout/i.test(block)||/\/client\/hideout\/areas\b/i.test(block))continue
  const time=Date.parse(block.slice(0,23).replace(' ','T'))
  const start=block.indexOf('{'),end=block.lastIndexOf('}')
  if(!Number.isFinite(time)||start<0||end<=start)continue
  let record
  try{record=JSON.parse(block.slice(start,end+1))}catch{continue}
  function add(area,level,snapshot){
   if(!Number.isInteger(level)||level<0||(!snapshot&&level===0))return
   if(!(Number.isInteger(area)&&area>=0)&&!/^[0-9a-f]{24}$/i.test(area))return
   events.push({time,area,level,snapshot})
  }
  const data=record.data??record
  const profile=data.characters?.pmc??data.profile??data
  const areas=profile.Hideout?.Areas??profile.hideout?.areas
  if(Array.isArray(areas))for(const area of areas){
   if(area)add(area.type??area.areaType,area.level,true)
  }
  const type=record.action??record.Action??record.type??data.type
  if(/^(HideoutUpgradeComplete|HideoutAreaUpgraded)$/i.test(type)&&record.success!==false&&!record.error&&!record.err&&!data.constructing){
   add(data.areaType??data.areaId,data.currentLevel??data.level,false)
  }
 }
}
function parse(app,push,extra=''){
 const events=[]
 for(const line of app.split(/\r?\n/)){
  if(!/^\d{4}-/.test(line))continue
  let m,ev
  if((m=line.match(/Session mode:\s*(\w+)/i)))ev={session:sessions[m[1].toLowerCase()]||null}
  else if((m=line.match(/scene preset path:maps\/([\w-]+)/i)))ev={map:scene(m[1])}
  else if(line.includes('|GameStarted:'))ev={start:true}
  else if(/Init: pstrGameVersion|GameFinished:|GameStopped:|OnApplicationQuit/.test(line))ev={stop:true}
  if(ev)events.push({...ev,time:Date.parse(line.slice(0,23).replace(' ','T'))})
 }
 for(const block of push.split(/(?=^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)/m)){
  const m=block.match(/"templateId"\s*:\s*"([a-f0-9]{24}) (description|successMessageText|failMessageText)"/i)
  if(!m)continue
  const state={description:'active',successMessageText:'done',failMessageText:'failed'}[m[2]]
  const type=Number(block.match(/"message"\s*:\s*\{[^{}]*?"type"\s*:\s*(\d+)/)?.[1])
  if(type!==({active:10,failed:11,done:12})[state])continue
  events.push({time:Date.parse(block.slice(0,23).replace(' ','T')),quest:m[1],state})
 }
 for(const source of [app,push,extra])hideoutEvents(source,events)
 return events.filter(e=>isFinite(e.time)).sort((a,b)=>a.time-b.time)
}
const cache=new Map()
function scan(folder){
 const result={folder,total:0,profiles:{regular:{},'pvp-season':{},pve:{}},hideout:{regular:{},'pvp-season':{},pve:{}},seen:[],mode:null,raid:null,lastMap:null,skipped:0}
 if(!folder||!fs.existsSync(folder))return result
 for(const dir of fs.readdirSync(folder).filter(d=>/^log_20/.test(d)).sort(bySession)){
  const home=path.join(folder,dir)
  try{
   const files=fs.readdirSync(home).filter(f=>/(application|push-notifications|backend|hideout)(_\d+)?\.log$/i.test(f)).sort()
   if(!files.length)continue
   const sig=files.map(f=>{const s=fs.statSync(path.join(home,f));return s.size+'@'+s.mtimeMs}).join('/')
   if(cache.get(home)?.sig!==sig){
    const read=re=>files.filter(x=>re.test(x)).map(x=>fs.readFileSync(path.join(home,x),'utf8')).join('\n')
    cache.set(home,{sig,events:parse(read(/application/i),read(/push-notifications/i),read(/backend|hideout/i))})
   }
   result.total++
   let mode=null,map=null
   for(const e of cache.get(home).events){
    if('session' in e){
     mode=e.session;result.raid=null;map=null
     if(mode){result.mode=mode;result.modeSince=e.time;if(!result.seen.includes(mode))result.seen.push(mode)}
    }
    if(e.map)map=e.map
    if(e.start&&map&&mode){result.lastMap=map;result.raid={map,mode,time:e.time}}
    if(e.stop)result.raid=null
    if(e.quest&&mode)result.profiles[mode][e.quest]={state:e.state,time:e.time}
    if(e.quest&&!mode)result.skipped++
    if(e.area!=null&&mode){
     const levels=result.hideout[mode],prev=levels[e.area]
     if(!prev||e.snapshot||e.level>=prev.level)levels[e.area]={level:e.level,time:e.time}
    }
   }
  }catch{result.skipped++}
 }
 if(result.raid&&Date.now()-result.raid.time>90*60*1000)result.raid=null
 return result
}
function shot(name){
 const parts=name.split('_')
 if(!/^\d{4}-\d\d-\d\d\[/.test(name)||!/\.(png|jpg|jpeg)$/i.test(name))return
 const xyz=parts[1]?.split(',').map(Number),q=parts[2]?.split(',').map(Number)
 if(xyz?.length!==3||q?.length!==4||![...xyz,...q].every(Number.isFinite))return
 const [a,b,c,d]=q
 return {x:-xyz[0],y:xyz[1],z:xyz[2],angle:Math.atan2(-2*(a*c+d*b),1-2*(a*a+b*b))}
}
function latest(folder,after){
 try{
  let best
  for(const name of fs.readdirSync(folder)){
   const pos=shot(name);if(!pos)continue
   const time=fs.statSync(path.join(folder,name)).mtimeMs
   if(time>=after&&(!best||time>best.time))best={...pos,time,file:name}
  }
  return best
 }catch{}
}
module.exports={locate,discover,parse,scan,shot,latest,scene}
