const {app,BrowserWindow,ipcMain,screen,dialog,globalShortcut,shell,clipboard}=require('electron')
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{Worker}=require('node:worker_threads')
const {maps:modelsAvailable}=require('./atlas.cjs'),logs=require('./logs.cjs'),{dest,promo,modes}=require('./sync.cjs')
const maps={...modelsAvailable,terminal:'Terminal'}
const test=process.argv.includes('--smoke')
const focusTest=test&&process.argv.includes('--focus-test')
let testRaid=null,testShotDir,uiReady=false
if(test){
 const dir=path.join(__dirname,'cache','test-profile')
 fs.mkdirSync(dir,{recursive:true});app.setPath('userData',dir)
}
if(!app.requestSingleInstanceLock()){app.quit();return}
const settings=path.join(app.getPath('userData'),'atlas.json')
function read(file,def){try{return JSON.parse(fs.readFileSync(file))}catch{return def}}
let cfg=test?{map:'customs'}:read(settings,{}),main,mini,tip,worker,folder,reader,last='',lastShot=0,hotkey=false,peek=false,prior=false,seq=0,syncing=false
function save(){if(!test){fs.writeFileSync(settings+'.tmp',JSON.stringify(cfg));fs.renameSync(settings+'.tmp',settings)}}
const pending=new Map()
const {parseItem,placeTip}=require('./tip.cjs')
const tipWidth=352
let tipRequest=0,anchor
function maskTip(bounds){
 if(!reader?.stdin.writable)return
 if(!bounds)return reader.stdin.write('\n')
 const {x,y,width,height}=bounds
 const a=screen.dipToScreenPoint({x,y}),b=screen.dipToScreenPoint({x:x+width-1,y:y+height-1})
 reader.stdin.write([a.x,a.y,b.x+2,b.y+2].join(' ')+'\n')
}
function hideTip(){
 anchor=null
 if(tip&&!tip.isDestroyed())tip.hide()
 maskTip(null)
}
function readItem(line,mode){
 if(line==='hide')return hideTip()
 const hit=parseItem(line,p=>screen.screenToDipPoint(p))
 if(!hit||peek||!cfg.ocr||cfg.mode!==mode)return
 hideTip()
 anchor={...hit,token:++tipRequest}
 send('itemFound',{mode,id:hit.id,token:anchor.token})
}
function send(event,data){if(main&&!main.isDestroyed())main.webContents.send('event',event,data)}
function background(name,width,height){
 const w=new BrowserWindow({show:false,transparent:true,frame:false,width,height,skipTaskbar:true,focusable:false,resizable:false,hasShadow:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),backgroundThrottling:false}})
 w.setAlwaysOnTop(true,'screen-saver');w.setIgnoreMouseEvents(true)
 w.loadFile('ui/overlay.html',{query:{name}})
 return w
}
let previousBounds,keys,backup,drag,transfer
function nativeFocus(command){
 const proc=keys
 if(!proc?.stdin.writable)return Promise.resolve(false)
 return new Promise(resolve=>{
  const finish=ok=>{clearTimeout(timer);proc.off('focusReply',finish);resolve(ok)}
  const timer=setTimeout(()=>finish(false),350)
  proc.once('focusReply',finish)
  proc.stdin.write(command+'\n')
 })
}
const controls=require('./controls.cjs'),models=require('./model.cjs')
cfg.keys={...controls.defaults,...cfg.keys}
let keySpec='',rebinding=false,editing=false,modelWorker,watcher,watchPath='',lastRaid,seenShot='',ocrMode
function shortcuts(){
 const spec=controls.encode(cfg.keys)
 if(keySpec===spec&&keys)return
 keySpec=spec;keys?.kill()
 hotkey=false
 const handle=main.getNativeWindowHandle().readUInt32LE(0)
 keys=spawn(path.join(__dirname,'Reader.exe'),[String(process.pid),spec,String(handle)],{windowsHide:true})
 const proc=keys
 proc.stdin.on('error',()=>proc.emit('focusReply',false))
 proc.on('error',()=>send('notice','Kısayol yardımcısı başlatılamadı'))
 proc.on('exit',()=>{if(keys===proc){keys=null;hotkey=false}})
 require('node:readline').createInterface({input:proc.stdout}).on('line',action=>{
  if(keys!==proc)return
  if(action==='ready'){hotkey=true;send('keyReady');return}
  if(['prepared','preparedGame','focused','unfocused','returned','returnedGame'].includes(action)){
   if(focusTest)fs.appendFileSync('cache/smoke.txt','Reader '+action+'\n')
   proc.emit('focusReply',action!=='unfocused');return
  }
  if(test||rebinding||!cfg.profiles)return
  if(action==='world')toggle()
  else if(Object.hasOwn(controls.defaults,action))send('action',action)
 })
}
let miniLayout=''
function arrange(){
 miniLayout=JSON.stringify([cfg.miniSize,cfg.miniAt,cfg.corner,cfg.opacity,editing])
 const size=cfg.miniSize||264
 const saved=editing&&mini.isVisible()?{x:mini.getBounds().x,y:mini.getBounds().y}:cfg.miniAt
 const r=(saved?screen.getDisplayNearestPoint(saved):screen.getPrimaryDisplay()).workArea
 const corner=cfg.corner??3
 const x=saved?.x??(corner%2===0?r.x+22:r.x+r.width-size-22)
 const y=saved?.y??(corner<2?r.y+22:r.y+r.height-size-92)
 mini.setBounds({width:size,height:size+49,x:Math.min(Math.max(r.x,x),r.x+r.width-size),y:Math.min(Math.max(r.y,y),r.y+r.height-size-49)})
}
function editMini(enable){
 drag=null
 editing=enable
 if(!enable){
  const [x,y]=mini.getPosition()
  cfg.miniAt={x,y};save();send('position',cfg.miniAt)
 }
 mini.setIgnoreMouseEvents(!enable)
 mini.webContents.send('event','edit',enable)
 arrange()
 if(enable&&!test)mini.showInactive()
}
async function toggle(){
 if(!cfg.profiles||!main||transfer)return
 transfer=true
 try{await changeMapWindow()}finally{transfer=false}
}
async function changeMapWindow(){
 if(peek){
  peek=false;send('back');main.setAlwaysOnTop(false)
  if(test&&!focusTest)return
  if(!prior){
   if(previousBounds&&!main.isMaximized())main.setBounds(previousBounds)
   await nativeFocus('return')
   if(!main.isMinimized())main.minimize()
  }
  else main.focus()
  return
 }
 prior=main.isVisible()&&!main.isMinimized()&&main.isFocused()
 if((!test||focusTest)&&!prior)await nativeFocus('prepare')
 hideTip()
 if(editing)editMini(false)
 if(main.isMinimized())main.restore()
 peek=true
 send('map');main.setAlwaysOnTop(true,'screen-saver')
 if(test&&!focusTest)return
 if(!prior){
  previousBounds=main.getNormalBounds()
  const b=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  main.setBounds({x:b.x+24,y:b.y+24,width:b.width-48,height:b.height-48})
 }
 main.setFocusable(true);main.setIgnoreMouseEvents(false)
 main.showInactive();main.moveTop();main.focus()
 if(!prior&&!await nativeFocus('focus')&&!main.isFocused()){
  send('notice','Harita odaklanamadı. Oyunda kenarlıksız pencere modunu kullan.')
 }
 main.webContents.focus()
}
function queueOpeningShot(proc,raid,file,time){
 if(!proc?.stdin.writable||!proc.opening||proc.opening.size>=3||proc.opening.has(file)||
    time<raid.time||time>raid.time+20000||!logs.shot(file)||!watchPath)return
 proc.opening.add(file)
 const filename=path.join(watchPath,file)
 // File watchers may notify before the game has finished writing the PNG.
 setTimeout(()=>{
  if(reader===proc&&proc.stdin.writable&&lastRaid?.time===raid.time&&proc.opening?.has(file)&&cfg.readExits!==false)
   proc.stdin.write('opening '+JSON.stringify([String(raid.time),filename])+'\n')
 },500)
}
function acceptShot(file,time){
 const raid=lastRaid
 if(!uiReady||!raid||!cfg.profiles?.[raid.mode]?.enabled||!file||time<raid.time||time<lastShot||seenShot===file)return
 const p=logs.shot(file)
 if(!p)return
 seenShot=file;lastShot=time
 queueOpeningShot(reader,raid,file,time)
 send('shot',{...p,time,map:raid.map,raid:raid.time})
}
function watchShots(){
 const dir=testShotDir||cfg.shots||path.join(app.getPath('documents'),'Escape from Tarkov','Screenshots')
 if(watchPath===dir&&watcher)return
 watcher?.close();watcher=null;watchPath=dir;lastShot=0;seenShot=''
 if(!fs.existsSync(dir))return
 watcher=fs.watch(dir,(event,file)=>{
  if(!file||file===seenShot||!lastRaid||!logs.shot(file))return
  const full=path.join(dir,file)
  fs.stat(full,(err,st)=>{if(!err&&dir===watchPath)acceptShot(file,st.mtimeMs>0?st.mtimeMs:Date.now())})
 })
 watcher.on('error',()=>{watcher?.close();watcher=null})
}
function sessionLogs(){
 if(test&&process.argv.includes('--gallery'))return sampleLogs
 const s=logs.scan(folder)
 if(test)s.raid=testRaid
 return s
}
function observe(){
 try{
  watchShots()
  const s=sessionLogs()
  const raw=JSON.stringify(s)
  if(lastRaid?.time!==s.raid?.time){lastShot=0;seenShot=''}
  lastRaid=s.raid
  if(raw!==last){last=raw;send('logs',s);ocr(cfg.ocr)}
  if(s.raid&&cfg.profiles?.[s.raid.mode]?.enabled){
   const p=logs.latest(watchPath,Math.max(lastShot+.001,s.raid.time))
   if(p&&p.time>lastShot)acceptShot(p.file,p.time)
  }
 }catch(e){send('notice','Loglar okunamadı · '+e.message)}
}
function ocr(prices){
 const ready=!!(lastRaid&&cfg.profiles?.[lastRaid.mode]?.enabled&&cfg.mode===lastRaid.mode)
 const scan=ready&&cfg.readExits!==false&&Object.hasOwn(modelsAvailable,lastRaid.map)
 // Keep OCR warm for the short-lived list displayed when spawning.
 const active=prices||(cfg.readExits!==false&&cfg.profiles?.[cfg.mode]?.enabled)
 function configure(){
  if(!prices)hideTip()
  const spec=['config',+!!prices,ready?lastRaid.time:0,ready?lastRaid.map:'-',+scan].join(' ')
  if(reader.spec!==spec&&reader.stdin.writable){
   reader.spec=spec;reader.stdin.write(spec+'\n')
   reader.opening=scan?new Set():null
   if(scan&&watchPath&&fs.existsSync(watchPath)){
    for(const file of fs.readdirSync(watchPath).sort()){
     if(reader.opening.size>=3)break
     if(!logs.shot(file))continue
     const st=fs.statSync(path.join(watchPath,file),{throwIfNoEntry:false})
     if(st)queueOpeningShot(reader,lastRaid,file,st.mtimeMs)
    }
   }
  }
 }
 if(reader&&(!active||ocrMode!==cfg.mode)){reader.kill();reader=null;hideTip()}
 if(reader)return configure()
 if(!active||test||!Object.hasOwn(modes,cfg.mode))return
 // Releases always use their isolated runtime. Only source checkouts use a venv.
 const bundled=fs.existsSync(path.join(__dirname,'runtime'))
 const py=bundled?path.join(__dirname,'runtime','python.exe'):
  [path.join(__dirname,'.venv','Scripts','python.exe'),path.join(app.getPath('home'),'AppData','Local','TarkovFiyat','venv','Scripts','python.exe')].find(p=>fs.existsSync(p))||'python.exe'
 ocrMode=cfg.mode
 const proc=reader=spawn(py,['-B','-u','-X','utf8','-m','ocr.bridge',cfg.mode],{cwd:__dirname,windowsHide:true})
 proc.stderr.on('data',msg=>console.error(msg.toString()))
 proc.stdin.on('error',()=>{}) // reader may exit while a measurement is in flight
 require('node:readline').createInterface({input:proc.stdout}).on('line',line=>{
  if(reader!==proc)return
  if(line.startsWith('exits ')){
   const [,stamp,map,...hits]=line.split(' ')
   if(!lastRaid||+stamp!==lastRaid.time||map!==lastRaid.map||cfg.readExits===false)return
   const rows=read(dest(ocrMode),{}).exits?.[map]||[]
   send('exits',{raid:+stamp,map,names:hits.map(i=>rows[+i]?.name).filter(Boolean)})
   return
  }
  readItem(line,ocrMode)
 })
 configure()
 proc.on('error',err=>console.error(err.message))
 proc.on('close',code=>{
  if(reader!==proc)return
  reader=null;hideTip()
  if(code)send('notice',bundled?'RapidOCR başlatılamadı. ZIP’in tamamını yeni bir klasöre çıkar.':'RapidOCR başlatılamadı. Python bağımlılıklarını kontrol et.')
 })
}
function refresh(mode){
 if(syncing||!Object.hasOwn(modes,mode)||test)return
 syncing=true;send('busy',true)
 const p=spawn(process.execPath,[path.join(__dirname,'sync.cjs'),mode],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,cwd:__dirname})
 p.on('close',code=>{syncing=false;send('busy',false);if(code)send('notice','Bağlantı sorunu · son kayıt korunuyor');else send('refresh',mode)})
}
ipcMain.handle('atlas',async(e,op,a,b,c)=>{
 if(e.sender===tip.webContents&&op==='tipSize'){
  if(!anchor||a!==anchor.token||!cfg.ocr||peek||!Number.isFinite(b))return
  const area=screen.getDisplayNearestPoint(anchor.cursor).workArea
  const width=Number.isFinite(c)?Math.max(1,Math.min(area.width,Math.ceil(c))):tipWidth
  const bounds=placeTip(anchor,area,width,Math.min(area.height,Math.max(60,Math.ceil(b))))
  tip.setBounds(bounds)
  maskTip(tip.getBounds())
  if(!test)tip.showInactive()
  return
 }
 if(e.sender===mini.webContents&&editing){
  if(op==='grab')drag={at:screen.getCursorScreenPoint(),from:mini.getBounds()}
  if(op==='release')drag=null
  if(op==='drag'&&drag){
   const p=screen.getCursorScreenPoint()
   mini.setPosition(drag.from.x+p.x-drag.at.x,drag.from.y+p.y-drag.at.y)
  }
  if(op==='zoom')send('action',a?'zoomIn':'zoomOut')
  if(op==='lock')editMini(false)
  return
 }
 if(e.sender!==main.webContents)return
 switch(op){
 case 'boot':return {cfg,defaults:controls.defaults,maps,modes,logs:sessionLogs(),hotkey,backup,shots:path.join(app.getPath('documents'),'Escape from Tarkov','Screenshots')}
 case 'data':if(Object.hasOwn(modes,a))return {...read(dest(a),{tasks:[],items:[]}),codes:read(dest('codes'),{list:[]})};break
 case 'save':{
  const cornerChange=cfg.corner!==a.corner||cfg.miniAt&&!a.miniAt
  cfg=a;save();shortcuts();watchShots();ocr(cfg.ocr)
  if(cornerChange&&editing){
   editing=false;arrange();editing=true
  }
  break
 }
 case 'binding':rebinding=!!a;break
 case 'editMini':editMini(!!a);break
 case 'drawing':{
   if(!Object.hasOwn(maps,a))return
   const key=({labs:'the-lab',groundzero:'ground-zero',streets:'streets-of-tarkov'})[a]||a
   const meta=require('./maps2d/maps.json').flatMap(g=>g.maps).find(m=>m.key===key&&m.projection==='interactive')
   const filename=path.basename(meta.svgPath||'Labs.svg')
   const svg=fs.readFileSync(path.join(__dirname,'maps2d','svg',filename),'utf8')
   const env=read(path.join(__dirname,'data',a,'model','environment.json'),null)
   const perimeter=env?.edge?.map(r=>r.map(([x,z])=>[x+env.x0,z+env.z0]))
   return {meta,svg,files:models.files(a).length,perimeter}
 }
 case 'model':{
  if(!Object.hasOwn(modelsAvailable,a)||![-3,-2,-1,0,1].includes(b))return
  if(b>=0&&(!Array.isArray(c)||c.length>32||!c.every(Number.isInteger)))return
  return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});modelWorker.postMessage({map:a,i:b,id,batch:c})})
 }
 case 'pick':{
   const r=await dialog.showOpenDialog(main,{properties:['openDirectory']})
   if(!r.filePaths[0])return
   if(a==='shots')return r.filePaths[0]
   const found=logs.locate(r.filePaths[0]);if(!found){send('notice','Bu klasörde Logs bulunamadı');return}
   folder=found;last='';observe();return found
 }
 case 'auto':folder=logs.discover();last='';observe();return folder
 case 'geo':
  if(a==='terminal'){
    if(b==='summary')return read(dest('terminal'),{spawns:[],exits:[],stairs:[],locks:[],places:[],loot:[]})
    if(b==='terrain')return {w:1,t:1,x0:0,z0:0,step:1,y:[-60]}
    return null
   }
   if(!Object.hasOwn(maps,a)||!['summary','terrain','floor','route'].includes(b))return
  return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});worker.postMessage({id,map:a,op:b,args:c})})
 case 'mini':{
   if(!a){if(!editing)mini.hide();return}
   if(miniLayout!==JSON.stringify([cfg.miniSize,cfg.miniAt,cfg.corner,cfg.opacity,editing]))arrange()
   mini.webContents.send('event','mini',{...a,opacity:cfg.opacity??.72});if(!test&&!mini.isVisible())mini.showInactive();break
 }
 case 'tip':{
   if(!cfg.ocr||!anchor||anchor.token!==b||peek)return
   const area=screen.getDisplayNearestPoint(anchor.cursor).workArea
   tip.webContents.send('event','tip',{card:a,token:b,maxHeight:area.height-20,maxWidth:area.width-20})
   break
 }
 case 'copy':clipboard.writeText(String(a));break
 case 'refresh':refresh(a);break
 case 'source':if(a==='promo')shell.openExternal(promo);break
 case 'escape':if(peek)toggle();break
 case 'miniwin':main.minimize();break
 case 'max':main.isMaximized()?main.unmaximize():main.maximize();break
 case 'close':app.quit();break
 case 'ready':uiReady=true;last='';lastShot=0;seenShot='';observe();ocr(cfg.ocr);break
 }
})
let sampleLogs
app.whenReady().then(async()=>{
 if(!await require('./first-run.cjs').prepare({BrowserWindow,dialog,test})){app.quit();return}
 if(test&&process.argv.includes('--gallery')){
  sampleLogs=require('./smoke.cjs').gallery(logs.scan(null),read(dest('pve'),{}).tasks)
 }else folder=logs.discover(cfg.folder)
 worker=new Worker(path.join(__dirname,'nav.cjs'))
 modelWorker=new Worker(path.join(__dirname,'model.cjs'))
 for(const w of [worker,modelWorker])w.on('message',({id,result,error})=>{const p=pending.get(id);pending.delete(id);if(error)p.reject(Error(error));else p.resolve(result)})
 main=new BrowserWindow({width:1310,height:855,minWidth:1000,minHeight:680,frame:false,show:false,backgroundColor:'#0d1012',webPreferences:{preload:path.join(__dirname,'preload.cjs'),backgroundThrottling:false}})
 main.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 main.webContents.on('will-navigate',e=>e.preventDefault())
 main.on('closed',()=>app.quit())
 main.on('minimize',()=>send('minimized',true))
 main.on('restore',()=>send('minimized',false))
 main.once('ready-to-show',()=>{if(!test){if(process.argv.includes('--background')){main.showInactive();main.minimize()}else main.show()}})
 mini=background('mini',312,362);tip=background('tip',tipWidth,280)
 backup=globalShortcut.register('Control+Shift+M',()=>{if(!test&&!rebinding)toggle()})
 main.on('blur',()=>{rebinding=false})
 shortcuts()
 main.loadFile('ui/index.html')
 app.on('second-instance',()=>{main.show();main.focus()})
 setInterval(()=>{if(uiReady)observe()},950)
 setInterval(()=>{if(cfg.mode&&!test)refresh(cfg.mode)},20*60*1000)
 if(test)require('./smoke.cjs')(main,app,mini,(map='customs')=>{
  const dir=fs.mkdtempSync(path.join(app.getPath('userData'),'shots-'))
  testRaid={time:Date.now()-2000,mode:'pve',map}
  testShotDir=dir;observe();return dir
 },toggle,tip,readItem,focusTest,names=>send('exits',{raid:testRaid.time,map:testRaid.map,names}))
})
app.on('before-quit',()=>{globalShortcut.unregisterAll();reader?.kill();keys?.kill();watcher?.close();worker?.terminate();modelWorker?.terminate()})
