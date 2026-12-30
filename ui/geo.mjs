export const names={labs:'the-lab',groundzero:'ground-zero',streets:'streets-of-tarkov'}
const title={'2nd Floor':'2. kat','3rd Floor':'3. kat','4th Floor':'4. kat','5th Floor':'5. kat',Tunnels:'Tüneller',Underground:'Yeraltı',Garage:'Garaj',Bunkers:'Sığınaklar','Second Level':'2. kat',Technical:'Teknik kat'}
export function project(meta,p){
 const {c,s}=meta
 return {u:-c*p.x-s*p.z,v:s*p.x-c*p.z}
}
export function invert(meta,u,v){
 const {c,s}=meta
 return {x:-c*u+s*v,z:-s*u-c*v}
}
export function prepare(meta){
 const angle=meta.coordinateRotation*Math.PI/180
 const geo={...meta,c:Math.round(Math.cos(angle)),s:Math.round(Math.sin(angle))}
 const [a,b]=(meta.svgBounds||meta.bounds).map(([x,z])=>project(geo,{x:-x,z}))
 geo.rect={u:Math.min(a.u,b.u),v:Math.min(a.v,b.v),w:Math.abs(b.u-a.u),h:Math.abs(b.v-a.v)}
 geo.layers=(meta.layers||[]).map((l,i)=>({...l,id:String(i),title:title[l.name]||l.name,svgLayer:l.svgLayer||(meta.key==='the-lab'?['Second_Level','Technical_Level'][i]:null)}))
 geo.base=meta.svgLayer||'First_Level'
 geo.floors=Object.fromEntries([['base',meta.key==='interchange'?'Otopark':'Zemin'],...geo.layers.map(l=>[l.id,l.title])])
 return geo
}
export function inside(e,p,margin=0){
 const [lo,hi]=e.height||[-Infinity,Infinity]
 if(p.y<lo-margin||p.y>=hi+margin)return false
 return !e.bounds?.length||e.bounds.some(([[x,z],[xx,zz]])=>-p.x>=Math.min(x,xx)-margin&&-p.x<=Math.max(x,xx)+margin&&p.z>=Math.min(z,zz)-margin&&p.z<=Math.max(z,zz)+margin)
}
export function floorAt(geo,p,last){
 if(!p)return geo.layers.find(l=>l.show)?.id||'base'
 const current=geo.layers.find(l=>l.id===last)
 const candidates=geo.layers.filter(l=>l.extents?.some(e=>inside(e,p)))
 const local=candidates.filter(l=>l.extents.some(e=>e.bounds?.length&&inside(e,p)))
 if(local.length)return (local.includes(current)?current:local.at(-1)).id
 if(current?.extents.some(e=>inside(e,p,.18)))return last
 if(geo.heightRange&&inside({height:geo.heightRange},p))return 'base'
 return candidates[0]?.id||'base'
}
export function floorRange(geo,id,p,building){
 const l=geo.layers.find(l=>l.id===id)
 const ext=l?.extents?.find(e=>p&&inside(e,p))||l?.extents?.[0]
 const [lo,hi]=ext?.height||geo.heightRange||[-1e4,1e4]
 if(building&&(!l||!ext||p&&inside(ext,p))&&building.hi>lo&&building.lo<hi)
  return {...building,lo:Math.max(lo,building.lo),hi:Math.min(hi,building.hi)}
 return {lo,hi,name:l?.title||geo.floors.base}
}
export async function loadDrawing(map){
 const {meta,svg,files,perimeter}=await window.atlas.call('drawing',map)
 const geo=prepare(meta)
 const xml=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement
 const layers={}
 async function make(id,group){
  const root=xml.cloneNode(true)
  const groups=Array.from(root.children)
  if(!groups.some(g=>g.id===group))return
  for(const g of groups){
   if(['style','metadata','defs','title','desc'].includes(g.localName)||g.id===group)continue
   if(id==='base'&&(!g.id||g.getAttribute('data-keep-with-group')===group))continue
   g.setAttribute('display','none')
  }
  root.setAttribute('preserveAspectRatio','none')
  root.setAttribute('width',Math.ceil(geo.rect.w*4));root.setAttribute('height',Math.ceil(geo.rect.h*4))
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(root))
  await img.decode()
  layers[id]=img
 }
 await Promise.all([make('base',geo.base),...geo.layers.filter(l=>l.svgLayer).map(l=>make(l.id,l.svgLayer))])
 if(!layers.base)throw Error('2D zemin bulunamadı')
 return {geo,layers,files,map,perimeter}
}
