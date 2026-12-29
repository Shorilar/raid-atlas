const {existsSync}=require('node:fs')
const {join}=require('node:path')
const {spawn}=require('node:child_process')
const {maps}=require('./atlas.cjs')
const {modes}=require('./sync.cjs')

function downloads(has=file=>existsSync(join(__dirname,'data',file))){
 const regions=Object.keys(maps)
 const jobs=[]
 const files=['nav3d.json','nav3d.bin','buildings.json','pois.json','spawns.json','stairs.json','locks.json','loot.json','places.json']
 if(regions.some(k=>files.some(f=>!has(k+'/'+f))))jobs.push(['atlas.cjs',[],'Navigation / Navigasyon'])
 // prepareExits reads each region's pois.json while building the catalogs.
 const refreshExits=regions.some(k=>!has(k+'/pois.json'))
 const missing=Object.keys(modes).filter(mode=>refreshExits||!has(mode+'.json'))
 if(missing.length)jobs.push(['sync.cjs',missing,'Catalogs / Kataloglar'])
 for(const map of regions){
  const model=map+'/model/'
  if(!has(model+'environment.json')||!has(model+'high.json')||!has(model+'outline.png')||!has(model+'area.png')||(map!=='streets'&&!has(model+'tiles.json')))
   jobs.push(['models.cjs',[map],maps[map]+' · 3D'])
 }
 return jobs
}

async function prepare({BrowserWindow,dialog,test=false}){
 const jobs=downloads()
 if(!jobs.length)return true
 const win=new BrowserWindow({show:!test,width:540,height:255,resizable:false,autoHideMenuBar:true,backgroundColor:'#10171c',webPreferences:{sandbox:true}})
 let child
 win.on('closed',()=>child?.kill())
 await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>Raid Atlas</title>
 <style>body{margin:32px;background:#10171c;color:#e6ecf2;font:15px Segoe UI}b{color:#ffc06a;letter-spacing:3px}progress{width:100%;accent-color:#4edabb}p{color:#aebfca}</style>
 <b>◇ RAID ATLAS</b><h3 id="step">Preparing / Hazırlanıyor</h3><progress></progress>
 <p>First launch downloads maps and catalogs. Keep this window open.<br>Haritalar ve kataloglar indiriliyor. Pencereyi açık tutun.</p>`))
 for(let i=0;i<jobs.length;i++){
  const [file,args,title]=jobs[i]
  if(win.isDestroyed())return false
  const status=(i+1)+' / '+jobs.length+'   '+title
  win.setProgressBar((i+0.5)/jobs.length)
  await win.webContents.executeJavaScript(`document.querySelector('h3').textContent=${JSON.stringify(status)};document.querySelector('progress').value=${(i+0.5)/jobs.length}`)
  for(;;){
   let reason=''
   const code=await new Promise(resolve=>{
    child=spawn(process.execPath,[join(__dirname,file),...args],{cwd:__dirname,windowsHide:true,env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','ignore','pipe']})
    child.stderr.on('data',b=>{reason=(reason+b).slice(-1200)})
    child.on('error',e=>{reason=e.message})
    child.once('close',resolve)
   })
   child=null
   if(win.isDestroyed())return false
   if(code===0)break
   if(test){console.error(status,reason);process.exitCode=1;return false}
   const {response}=await dialog.showMessageBox(win,{type:'error',message:status+' · Download failed / İndirme başarısız',detail:reason,buttons:['Retry / Tekrar dene','Exit / Çık'],cancelId:1})
   if(response!==0||win.isDestroyed())return false
  }
 }
 // Let the main window open before closing the last setup window.
 win.hide()
 setImmediate(()=>{if(!win.isDestroyed())win.destroy()})
 return true
}
module.exports={downloads,prepare}
