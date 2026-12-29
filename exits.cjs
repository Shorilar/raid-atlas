const fs=require('node:fs'),path=require('node:path')
function prepareExits(map,m,en,tr){
 const file=path.join(__dirname,'data',map,'pois.json')
 if(!fs.existsSync(file))return []
 const out=[]
 const listed=JSON.parse(fs.readFileSync(file)).exfils.filter(e=>['shared','pmc'].includes(e.kind))
 for(const raw of m.extracts.filter(r=>['shared','pmc'].includes(r.faction))){
  const p=raw.position,name=en[raw.name]
  if(!name||listed.some(e=>e.name===name||Math.hypot(e.p[0]+p.x,e.p[2]-p.z)<4))continue
  listed.push({p:[-p.x,p.y,p.z],name,extra:true})
 }
 for(const e of listed){
  const [x,y,z]=e.p,name=e.name.replace(/^ZB-1013 .*/,'ZB-1013')
  const feed=m.extracts.find(o=>o.faction!=='scav'&&Math.hypot(o.position.x+x,o.position.z-z)<4)
  const aliases=[...new Set([name,en[feed?.name],tr[feed?.name]].filter(Boolean))]
  out.push({x,y,z,name,aliases,note:e.note||(e.extra?'Koşulları oyundan doğrula.':'')})
 }
 return withScav(map,out,m.extracts,en,tr)
}
function withScav(map,out,extracts=[],en={},tr={}){
 const file=path.join(__dirname,'data',map,'pois.json')
 if(!fs.existsSync(file))return out
 for(const e of JSON.parse(fs.readFileSync(file)).exfils){
  if(e.kind!=='scav'||out.some(o=>o.name===e.name))continue
  const [x,y,z]=e.p
  const feed=extracts.find(o=>o.faction==='scav'&&Math.hypot(o.position.x+x,o.position.z-z)<4)
  const aliases=[...new Set([e.name,en[feed?.name],tr[feed?.name]].filter(Boolean))]
  out.push({x,y,z,name:e.name,aliases,scav:true})
 }
 return out
}
module.exports={prepareExits,withScav}

