import {msg,count,language} from './i18n.mjs'
import {roomCamera,roomLayer,roomContains} from './interior.mjs'
import {project,invert,floorAt} from './geo.mjs'
import {render3D,resetScene} from './scene.js'
import {targetPoints} from './needs.mjs'
import {drawHazards} from './minefields.mjs'
import {nearbyExits,exitRange,exitTint,labelLayout,labelAnchor,mapPlaces} from './minimap.mjs'
const colors={gold:'#ffbe57',blue:'#70d4ff',white:'#f0eee4',purple:'#deb0ff'}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const containers={c_files:'F',c_jacket:'J',c_bag:'B',c_pc:'PC',c_toolbox:'T',c_safe:'S',c_med:'+'}
let origin,scale,drag,moved,current,callback,lastPreview
let yaw=0,tilt=.81
function camera(state,small=false){
 const geo=state.drawing.geo
 if(!state.cfg.three)return {geo,pitch:0}
 if(small)return {geo,pitch:.81}
 if(state.preview)return {geo:{...geo,c:origin.c,s:origin.s},pitch:.81}
 const a=Math.atan2(geo.s,geo.c)+yaw
 return {geo:{...geo,c:Math.cos(a),s:Math.sin(a)},pitch:tilt}
}
const mini=document.createElement('canvas')
const miniGround=document.createElement('canvas')
const redraw=()=>{if(current)chart(current,callback)}
export function centerMap(){origin=null;scale=null;lastPreview=null;yaw=0;tilt=.81}
export function focus(p){origin={...p};scale=current?.cfg.three&&current?.building?12:4.5}
export function focusGoal(points){
 const avg=k=>points.reduce((v,p)=>v+p[k],0)/points.length
 origin={x:avg('x'),y:avg('y'),z:avg('z')}
 const el=document.querySelector('#world')
 scale=Math.min(18,Math.min(el.clientWidth,el.clientHeight)*.4/Math.max(1,...points.map(p=>dist(origin,p))))
}
export function resetChart(){resetScene();centerMap();current=null}
function view(state,mini){
 if(!state.cfg.three)return state
 if(!mini&&state.preview)return {...state,layer:state.preview}
 if(state.building){
  const b=state.area.rooms[state.building.index]
  if(mini||scale>2&&origin&&dist(origin,b)<Math.max(b.w,b.h)*b.cell)
   return {...state,layer:roomLayer(b,state.building.level+b.g)}
  return {...state,layer:null}
 }
 return state
}
function draw(canvas,state,small=false){
 state=view(state,small)
 const {area:a,pos:p,drawing,layer,cfg}=state
 const three=cfg.three,{geo,pitch}=camera(state,small)
 const w=small?cfg.miniSize:canvas.clientWidth,h=small?cfg.miniSize:canvas.clientHeight
 if(!w||!h)return
 const density=small?2:three?Math.max(1,Math.min(devicePixelRatio,2,Math.sqrt(6000000/(w*h)))):1
 function prepareCanvas(el){
  el.width=Math.round(w*density);el.height=Math.round(h*density)
  const context=el.getContext('2d')
  context.scale(density,density)
  context.imageSmoothingQuality='high'
  return context
 }
 let ctx=prepareCanvas(small?miniGround:canvas)
 const center=small?p||origin:origin
 const radius=small&&layer?.room?Math.min(cfg.radius,Math.max(12,layer.room.cell*Math.max(layer.room.w,layer.room.h)*.65)):cfg.radius
 const cp=project(geo,center),s=small?w/(2*radius):scale
 function xy(o){
  const z=project(geo,o)
  return [w/2+(z.u-cp.u)*s,h/2+((z.v-cp.v)*Math.cos(pitch)-((o.y??center.y??0)-(center.y||0))*Math.sin(pitch))*s]
 }
 const floor=state.floor
 if(three)render3D(ctx,state,center,s,pitch,redraw,small,geo)
 else{
  const r=geo.rect,x=w/2+(r.u-cp.u)*s,y=h/2+(r.v-cp.v)*s
  const img=drawing.layers[floor],base=drawing.layers.base
  ctx.globalAlpha=img&&img!==base?.24:1
  ctx.drawImage(base,x,y,r.w*s,r.h*s)
  ctx.globalAlpha=1
  if(img&&img!==base)ctx.drawImage(img,x,y,r.w*s,r.h*s)
  const tile=layer?.detail
  if(tile&&(!img||img===base)&&s>1.4){
   if(!tile.image){
    const c=tile.image=document.createElement('canvas')
    c.width=c.height=tile.w
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(tile.pixels),tile.w),0,0)
   }
   const [tx,ty]=xy(tile),k=tile.step*s
   ctx.save()
   ctx.transform(-geo.c*k,geo.s*k,-geo.s*k,-geo.c*k,tx,ty)
   ctx.globalAlpha=Math.min(1,s/3)
   ctx.drawImage(tile.image,0,0);ctx.restore()
  }
 }
 if(!layer?.room){
  const exits=small?state.miniExits:state.visibleExits
  const showExit=exits?.some(e=>e.flare&&(!small||p&&dist(p,e)<=exitRange))
  drawHazards(ctx,state,xy,w,h,!!showExit)
 }
 ctx.save()
 ctx.globalCompositeOperation='destination-over'
 ctx.fillStyle='#10191d';ctx.fillRect(0,0,w,h)
 ctx.restore()
 if(small)ctx=prepareCanvas(canvas)
 const spacing=s>4?10:s>2?25:s>.6?50:100
 function line(start,end,color,lw=1){
  ctx.beginPath();ctx.moveTo(...start);ctx.lineTo(...end);ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.stroke()
 }
 const used=[],hits=[],occupied=[],questLabels=[]
 const layout=small?labelLayout(w):null
 const exitColor=exitTint(state.exitVerified)
 const transitColor='#ff893a'
 let hint=''
 const routing=cfg.routes[state.cfg.map]
 if(routing)for(const leg of state.route||[]){
  ctx.save();ctx.beginPath()
  let last
  for(const q of leg.path){
   const point=xy(q)
   if(last){
    ctx.lineTo(...point)
    layout?.reserveLine(last,point)
   }else ctx.moveTo(...point)
   last=point
  }
  ctx.lineJoin='round'
  if(leg.direct)ctx.setLineDash([7,5])
  ctx.strokeStyle='#0c1418db';ctx.lineWidth=small?4:6;ctx.stroke()
  ctx.strokeStyle=leg.direct?'#ffe0a8':'#ffb740';ctx.lineWidth=small?2:3;ctx.stroke();ctx.restore()
 }
 function valid(o){
  if(three&&layer?.room)return roomContains(layer.room,o)&&(o.y==null||o.y>=layer.lo&&o.y<layer.hi)
  if(!layer||o.y==null)return true
  if(layer.index!=null&&p&&dist(p,o)<28)return o.y>=layer.lo-.15&&o.y<layer.hi+.15
  return floorAt(geo,o)===floor
 }
 // A floor filter should not hide remote objectives or active exits on the overview.
 const overview=!small&&!layer?.room
 const objectiveVisible=o=>valid(o)||(overview&&p&&dist(p,o)>32)
 function dot(o,icon,color,label='',size=5,force=false,show=false,goal=null){
  if(!show&&!valid(o))return
  const [x,y]=xy(o)
  if(x<0||y<0||x>w||y>h)return
  const exit=icon==='↗'
  const hit=!small&&o.name?{x,y,title:o.name+(o.note?' · '+msg(o.note):''),goal}:null
  if(hit)hits.push(hit)
  if(small){
   label=''
   size=icon==='!'?9:exit?8:force?7:Math.max(2.6,size*cfg.iconScale/100)
   if(!force&&occupied.some(q=>Math.abs(q.x-x)<size*1.4&&Math.abs(q.y-y)<size*1.4))return
   occupied.push({x,y})
   layout.reserve(x,y,size+1)
  }
  if(icon==='⇄'){
   if(!small)used.push([x,y,2*size+4])
   ctx.fillStyle='#2a1105';ctx.fillRect(x-size,y-size,size*2,size*2)
   ctx.lineWidth=2;ctx.strokeStyle=transitColor;ctx.strokeRect(x-size,y-size,size*2,size*2)
   for(const d of [-1,1]){
    line([x-5*d,y-2*d],[x+5*d,y-2*d],color,1.8)
    line([x+2*d,y-5*d],[x+5*d,y-2*d],color,1.8)
   }
  }else if(icon==='◇'){
   ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4)
   ctx.fillStyle='#092c33';ctx.fillRect(-size/2,-size/2,size,size)
   ctx.strokeStyle=color;ctx.lineWidth=small?1:1.8;ctx.strokeRect(-size/2,-size/2,size,size)
   ctx.restore()
  }else if(exit){
   const ink='#032014'
   if(!small)used.push([x,y,2*size+4])
   ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2)
   ctx.fillStyle=state.exitVerified?color:ink;ctx.fill()
   ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.stroke()
   ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()
   const arrow=state.exitVerified?ink:color
   line([x-3,y+3],[x+3,y-3],arrow,2)
   line([x-3,y-3],[x+3,y-3],arrow,2)
   line([x+3,y-3],[x+3,y+3],arrow,2)
  }else if(icon){
   ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fillStyle='#071014';ctx.fill()
   ctx.strokeStyle=color;ctx.lineWidth=small&&icon!=='!'?1:1.6;ctx.stroke()
   ctx.fillStyle=color;ctx.font='bold '+(size+3)+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(icon,x,y+.4)
  }
  if(label){
   const text=label
   let ty=y+(icon?size+10:0)
   ctx.font=(icon?'600 11px':'bold 12px')+' "IBM Plex Sans",sans-serif'
   const tw=ctx.measureText(text).width+10
   const tx=Math.max(tw/2+3,Math.min(w-tw/2-3,x))
   const blocked=v=>used.some(([a,b,c])=>Math.abs(a-tx)<(tw+c)/2&&Math.abs(b-v)<18)
   if(force){
    const rows=[ty,y-size-10,ty+19,y-size-29,ty+38]
    ty=rows.find(v=>v>=9&&v<h-9&&!blocked(v))??Math.min(h-10,ty)
   }else if(blocked(ty)){
    if(icon)return
    ty=[y-19,y+19].find(v=>v>=9&&v<h-9&&!blocked(v))
    if(ty==null)return
   }
   if(goal&&hit)hit.label={tx,ty,tw}
   used.push([tx,ty,tw]);ctx.fillStyle=exit?'#032014':'#0a0f12d9';ctx.fillRect(tx-tw/2,ty-8,tw,17)
   ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,tx,ty)
  }
 }
 if(s>1.2||small){
  const r=radius,boxes=[],lootCells=new Map()
  if(state.cfg.loot)for(const o of a.loot){
   if((small&&dist(o,center)>r)||!valid(o))continue
   const [x,y]=xy(o)
   if(x<0||x>w||y<0||y>h)continue
   if(small){
    const priority=o.stash?3:o.kind?.startsWith('c_')?2:1
    const grid=Math.max(6,Math.round(cfg.iconScale*.15))
    const k=Math.floor(y/grid)*1024+Math.floor(x/grid)
    if(!lootCells.has(k)||lootCells.get(k).priority<priority)lootCells.set(k,{x,y,priority})
    continue
   }
   if(s>=7&&containers[o.kind]){
    if(boxes.some(([a,b])=>Math.hypot(a-x,b-y)<15))continue
    boxes.push([x,y])
    ctx.fillStyle='#12171bea';ctx.fillRect(x-8,y-8,16,16)
    ctx.strokeStyle='#bfcbd3';ctx.lineWidth=1;ctx.strokeRect(x-8,y-8,16,16)
    ctx.fillStyle='#f7f5e9';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(containers[o.kind],x,y)
    hits.push({x,y,title:o.name});continue
   }
   if(!small&&o.name)hits.push({x,y,title:o.name})
   ctx.fillStyle=o.stash?colors.purple:'#e1efe699'
   const size=(o.stash?5:2.6)*(small?cfg.iconScale/75:1);ctx.fillRect(x-size/2,y-size/2,size,size)
  }
  for(const {x,y,priority:k} of lootCells.values()){
   const size=Math.max(.75,cfg.iconScale/75)*[0,2.1,3,3.8][k]
   layout.reserve(x,y,size+1)
   ctx.fillStyle=['','#61f4e1','#ffd37d','#dc9aff'][k]
   ctx.lineWidth=1.5;ctx.strokeStyle='#0a1016'
   ctx.beginPath()
   if(k===1)ctx.arc(x,y,size,0,Math.PI*2)
   else ctx.rect(x-size,y-size,size*2,size*2)
   ctx.stroke();ctx.fill()
  }
  if(state.cfg.locks)for(const o of a.locks)if(!small||dist(o,center)<r)dot(o,'K',layer?.room?colors.gold:colors.blue,!small&&s>=5?o.name.replace(/ key$/i,''):'',6)
  if(state.cfg.stairs&&(s>2.5||small)){
   const shown=[]
   for(const o of a.stairs){
    if(dist(o,center)>(small?r:Math.max(w,h)/s)||shown.some(k=>dist(k,o)<5))continue
    if(state.layer&&(o.y1<state.layer.lo||o.y0>state.layer.hi))continue
    shown.push(o);dot({...o,y:(o.y0+o.y1)/2,name:msg('Merdiven')},(o.y0+o.y1)/2>=(p?.y||0)-1?'↑':'↓','#ff9983','',7)
   }
  }
 }
 if(!small&&state.cfg.spawn)for(const o of a.spawns)dot(o,'S','#a7b6c3','',6)
 if(!small){
  for(const o of state.visibleExits||a.exits)dot(o,'↗',exitColor,o.name,9,state.exitVerified,overview&&(state.exitVerified||o.flare))
  if(cfg.transits!==false)for(const o of state.transits||[])dot(o,'⇄',transitColor,o.name,9,true,overview)
  for(const o of a.places)dot(o,'','#e7eee9',o.name.toLocaleUpperCase('en'))
 }
 for(const o of state.goals){
  const targets=targetPoints(o,q=>{
   const [x,y]=xy(q)
   return objectiveVisible(q)&&x>=0&&x<w&&y>=0&&y<h
  })
  const chosen=targets.find(t=>t.primary)
  if(small){
   const point=chosen?.p||o.points.filter(objectiveVisible).sort((a,b)=>dist(a,p)-dist(b,p))[0]
   if(point)questLabels.push({point,title:o.title,distance:dist(point,p)})
  }
  for(const {p:q,primary} of targets){
   const multi=o.points.length>1
   const name=multi?o.title+' · '+count(o.points.length,'olası konum'):o.title
   if(primary)dot({...q,name:o.name},'!',colors.gold,!small&&s>1.35?name:'',9,small,true,o)
   else if(dist(chosen.p,q)*s>(small?7:15))dot({...q,name:o.name+' · '+msg('Olası konum')},'◇','#59e0e5','',8,false,true,o)
  }
 }
 for(const [i,o] of state.markers.entries()){
  dot(o,routing?String(i+1):'◆',routing?colors.gold:colors.purple,small?'':msg('İşaret')+' '+(i+1),routing?10:8,routing,routing&&!layer?.room)
 }
 if(small){
  layout.reserve(w/2,h/2,13)
  layout.reserve(21,15,16,10)
  if(three&&!drawing.loaded)layout.reserve(58,15,53,10)
  const exits=nearbyExits(state.miniExits||[],p,xy,valid,w)
  const transits=cfg.transits===false?[]:nearbyExits(state.transits||[],p,xy,valid,w)
  for(const {o} of transits)dot(o,'⇄',transitColor,'',8,true,true)
  for(const {o} of exits)dot(o,'↗',exitColor,'',8,true,true)
  function caption(x,y,text,kind='place',edge=false){
   const exit=kind==='exit',quest=kind==='quest'
   ctx.font='bold 11px Arial'
   const width=Math.min(w-10,Math.ceil(ctx.measureText(text).width)+10)
   const spot=layout.place(x,y,width,exit,edge)
   if(!spot)return
   const [tx,ty]=spot
   ctx.textBaseline='middle';ctx.textAlign='center'
   ctx.fillStyle=exit?'#032014':quest?'#171307f5':'#060f14ed'
   ctx.fillRect(tx-width/2,ty-8,width,16)
   if(exit){
    ctx.lineWidth=1;ctx.strokeStyle=exitColor
    ctx.strokeRect(tx-width/2,ty-8,width,16)
   }
   ctx.fillStyle=exit?exitColor:quest?'#ffc14d':kind==='transit'?transitColor:'#f1f6f5'
   ctx.fillText(text,tx,ty+.5,width-8)
   return true
  }
  if(cfg.exitNames&&exits.length){
   const {o,distance}=exits[0]
   hint=(state.exitVerified?'↗ ':msg('Olası ↗')+' ')+Math.round(distance)+' m · '+o.name
   for(const {o,x,y} of exits)caption(x,y,'↗ '+o.name,'exit')
  }
  for(const {o,x,y} of transits)caption(x,y,o.name,'transit')
  function candidates(list){
   return list.map(o=>({...o,anchor:labelAnchor(xy(o.point),w,o.distance)}))
    .filter(o=>o.anchor&&(!o.anchor.edge||!layer?.room))
    .sort((a,b)=>Number(a.anchor.edge)-Number(b.anchor.edge)||a.distance-b.distance)
  }
  const tasks=candidates(questLabels)
  // A roof anchor still names the building on the floor the player occupies.
  a.miniPlaces??=mapPlaces(a.places,geo,state.land)
  const places=candidates(a.miniPlaces.filter(o=>{
   if(o.bottom!=null&&(p.y<o.bottom-.5||p.y>o.top+.5))return false
   return o.name===state.building?.name||valid(o)
  }).map(o=>({
   title:o.name.toUpperCase(),distance:dist(o,p),point:o.name===state.building?.name?{...o,y:p.y}:o
  })))
  function showNames(list,kind,maxEdge){
   const shown=new Set()
   for(const {title,distance,anchor:{x,y,edge,arrow}} of list){
    if(kind==='place'&&shown.size>=Math.max(3,Math.floor(w/65)))break
    if(shown.has(title)||(edge&&shown.size>=maxEdge))continue
    const text=edge?arrow+' '+title+' · '+Math.round(distance)+' m':title
    if(caption(x,y,text,kind,edge))shown.add(title)
   }
   return shown.size
  }
  const namedTasks=showNames(tasks,'quest',1)
  const namedPlaces=showNames(places,'place',2)
  if(!hint&&!namedTasks&&tasks.length)hint='! '+tasks[0].title+' · '+Math.round(tasks[0].distance)+' m'
  if(!hint&&!namedPlaces&&places.length)hint=places[0].title+' · '+Math.round(places[0].distance)+' m'
 }
 function player(o){
  const [x,y]=xy(o)
  ctx.save();ctx.translate(x,y)
  if(small)ctx.scale(.72,.72)
  if(!Number.isFinite(o.angle)){
   ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2)
   ctx.strokeStyle='#081b28';ctx.lineWidth=4;ctx.stroke()
   ctx.fillStyle=colors.blue;ctx.fill();ctx.restore()
   return
  }
  const dir=project(geo,{x:Math.sin(o.angle),z:Math.cos(o.angle)})
  ctx.rotate(Math.atan2(dir.u,-dir.v*Math.cos(pitch)))
  ctx.fillStyle='#72d5ff38';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,48,-2.13,-1.01);ctx.fill()
  ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(10,11);ctx.lineTo(0,6);ctx.lineTo(-10,11);ctx.closePath()
  ctx.strokeStyle='#081b28';ctx.lineWidth=4;ctx.stroke()
  ctx.fillStyle=colors.blue;ctx.fill()
  ctx.restore()
 }
 if(p&&(!layer?.room||valid(p)))player(p)
 ctx.textBaseline='middle';ctx.textAlign='left';ctx.font='bold 11px monospace';ctx.fillStyle='#c6d4d5'
 ctx.fillStyle='#101719c9';ctx.fillRect(6,6,three&&!drawing.loaded?104:29,18)
 ctx.fillStyle='#e1e8eb';ctx.fillText(three?(drawing.loaded?'3D':msg('3D yükleniyor')):'2D',13,15)
 if(!small){canvas.hits=hits;ctx.fillText(spacing+' m',15,h-28);line([15,h-16],[15+spacing*s,h-16],'#c6d4d5',2)}
 return hint
}

function hoverMap(canvas,x,y){
 const tip=document.querySelector('#goalTip')
 const hits=canvas.hits||[]
 // A quest can share a spot with a container or a named building.
 let best=Infinity,hit
 for(const h of hits){
  if(!h.goal)continue
  const d=(h.x-x)**2+(h.y-y)**2
  if(d<=11**2&&d<=best){hit=h;best=d}
 }
 hit??=hits.find(h=>h.label&&Math.abs(h.label.tx-x)<=h.label.tw/2&&Math.abs(h.label.ty-y)<=9)
 if(!hit){
  tip.hidden=true
  canvas.title=hits.find(h=>Math.abs(h.x-x)<9&&Math.hypot(h.x-x,h.y-y)<9)?.title||''
  return
 }
 canvas.title=''
 if(tip.hidden||tip.hit!==hit){
  tip.replaceChildren()
  const goals=new Set([hit.goal])
  for(const h of hits)if(h.goal&&Math.hypot(h.x-hit.x,h.y-hit.y)<3)goals.add(h.goal)
  for(const g of goals){
   const title=document.createElement('strong'),task=document.createElement('div')
   title.textContent=g.title+(g.points.length>1?' · '+count(g.points.length,'olası konum'):'')
   task.textContent=g.text+(g.count>1&&!/\b\d+\s+(tane|adet|PMC|Scav)/i.test(g.text)?' × '+g.count:'')
   tip.append(title,task)
  }
  tip.hit=hit
  tip.hidden=false
 }
 const left=x+16+tip.offsetWidth<=canvas.clientWidth?x+14:x-tip.offsetWidth-14
 const top=y+16+tip.offsetHeight<=canvas.clientHeight?y+14:y-tip.offsetHeight-14
 tip.style.left=Math.max(4,left)+'px'
 tip.style.top=Math.max(4,top)+'px'
}

export function chart(state,act){
 if(!state.land||!state.drawing)return
 current=state;callback=act
 const canvas=document.querySelector('#world'),d=state.land,r=state.drawing.geo.rect
 origin??=invert(state.drawing.geo,r.u+r.w/2,r.v+r.h/2)
 if(state.cfg.mini&&!state.pos&&(state.waitingMap||state.miniPreview||state.editing)){
  const size=mini.width=mini.height=state.cfg.miniSize
  const ctx=mini.getContext('2d'),fit=Math.min(size/r.w,size/r.h)
  ctx.fillStyle='#10191d';ctx.fillRect(0,0,size,size)
  ctx.drawImage(state.drawing.layers.base,(size-r.w*fit)/2,(size-r.h*fit)/2,r.w*fit,r.h*fit)
  const hint=state.waitingMap?state.waitingMap+' · '+msg('Konum bekleniyor'):msg('Minimap önizlemesi')
  const info=state.editing?msg('Sürükleyerek konumlandır'):state.waitingMap?msg('Oyunda ekran görüntüsü al'):msg('Aktif raid algılanmadı')
  window.atlas.call('mini',{language,img:mini.toDataURL(),hint,info})
 }else if(state.cfg.mini&&state.pos){
  const hint=draw(mini,state,true)
  const hintColor=hint.startsWith('!')?colors.gold:hint.includes('↗')?exitTint(state.exitVerified):colors.white
  window.atlas.call('mini',{language,img:miniGround.toDataURL(),marks:mini.toDataURL(),hint,hintColor,info:state.locText||msg('Sürükleyerek konumlandır')})
 }else window.atlas.call('mini',null)
 if(!canvas)return
 if(state.preview){
  if(lastPreview!==state.preview){
   lastPreview=state.preview
   origin=roomCamera(state.preview,canvas.clientWidth,canvas.clientHeight)
   scale=origin.zoom
  }
 }
 const fit=.93*Math.min(canvas.clientWidth/r.w,canvas.clientHeight/r.h)
 scale??=fit
 const hideTip=()=>{
  canvas.pointer=null
  canvas.title=''
  document.querySelector('#goalTip').hidden=true
 }
 const render=()=>{
  draw(canvas,state)
  if(canvas.pointer)hoverMap(canvas,...canvas.pointer)
 }
 render()
 const unproject=(dx,dy,base)=>{
  const {geo,pitch}=camera(state)
  const p=project(geo,base)
  return invert(geo,p.u+dx/scale,p.v+dy/scale/Math.cos(pitch))
 }
 function pos(e){
  const x=e.offsetX-canvas.clientWidth/2,y=e.offsetY-canvas.clientHeight/2
  let q=unproject(x,y,origin)
  for(let i=0;i<2;i++){
   const ix=Math.floor((q.z-d.z0)/d.step)*d.w+Math.floor((q.x-d.x0)/d.step)
   const height=state.preview?state.preview.y:state.layer&&state.pos?state.pos.y:d.y[ix]>-999?d.y[ix]:state.pos?.y||0
   if(state.cfg.three)q=unproject(x,y+(height-(origin.y||0))*scale*Math.sin(camera(state).pitch),origin)
   q.y=height
  }
  return q
 }
 canvas.onpointerleave=hideTip
 canvas.onpointerdown=e=>{
  hideTip();moved=false
  drag={x:e.clientX,y:e.clientY,origin:{...origin},yaw,tilt,rotate:e.button===2&&state.cfg.three&&!state.preview}
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(!drag){
   canvas.pointer=[e.offsetX,e.offsetY]
   hoverMap(canvas,...canvas.pointer);return
  }
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(Math.hypot(dx,dy)<4&&!moved)return
  moved=true
  if(drag.rotate){
   yaw=drag.yaw+dx*.006
   tilt=Math.max(0,Math.min(1.19,drag.tilt+dy*.004))
  }else origin={...drag.origin,...unproject(-dx,-dy,drag.origin)}
  render()
 }
 canvas.onpointerup=e=>{drag=null;if(!moved)act(pos(e),e.button===2)}
 canvas.onpointercancel=()=>{drag=null}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onwheel=e=>{
  e.preventDefault()
  const before=pos(e)
  scale=Math.min(48,Math.max(fit*.6,scale*Math.exp(-e.deltaY*.00155)))
  const after=pos(e);origin.x+=before.x-after.x;origin.z+=before.z-after.z
  render()
 }
 canvas.zoom=factor=>{scale=Math.min(48,Math.max(fit*.6,scale*factor));render()}
}
