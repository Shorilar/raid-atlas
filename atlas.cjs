const fs=require('node:fs'),path=require('node:path')
const maps={customs:"Customs",reserve:"Reserve",factory:"Factory",groundzero:"Ground Zero",woods:"Woods",interchange:"Interchange",shoreline:"Shoreline",lighthouse:"Lighthouse",labs:"The Lab",streets:"Streets of Tarkov"}
const source=k=>'https://calebhnatiw.github.io/'+(k==='customs'?'Tarkov-Customs-Map/':'eft/'+k+'/')
async function atlas(k){
 const folder=path.join(__dirname,'data',k)
 fs.mkdirSync(folder,{recursive:true})
 async function get(file,out=file){
  const dest=path.join(folder,out)
  if(fs.existsSync(dest))return
  for(let i=0;i<3;i++)try{
    const remote={'nav3d.json':'paths/walk-levels.json','nav3d.bin':'paths/walk-levels.bin','buildings.json':'look/floors.json','pois.json':'markers/exits.json','spawns.json':'markers/starts.json','stairs.json':'paths/steps.json','locks.json':'markers/doors.json','loot.json':'markers/pickups.json'}
    const r=await fetch(source(k)+(remote[file]||file),{signal:AbortSignal.timeout(60000)})
    if(!r.ok)throw Error(r.status)
    let buf=Buffer.from(await r.arrayBuffer())
    if(!file){
      const s=buf.toString(),p=s.match(/"places"\s*:\s*(\[[^\]]*\])/)
      buf=JSON.stringify(p?JSON.parse(p[1]):[])
    }else if(out.endsWith('.json'))JSON.parse(buf.toString())
    fs.writeFileSync(dest+'.part',buf)
    fs.renameSync(dest+'.part',dest)
    break
  }catch(e){if(i===2||e.message==='404'){console.error(k,out,e.message);process.exitCode=1;break}}
 }
 await Promise.all(['nav3d.json','nav3d.bin','buildings.json','pois.json','spawns.json','stairs.json','locks.json','loot.json'].map(f=>get(f)).concat(get('','places.json')))
 console.log(k,fs.readdirSync(folder).length)
}
module.exports={maps,source}
if(require.main===module)(async()=>{const list=Object.keys(maps);for(let i=0;i<list.length;i+=2)await Promise.all(list.slice(i,i+2).map(atlas))})()
