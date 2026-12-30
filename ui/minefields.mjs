import * as clipping from '../node_modules/polygon-clipping/dist/polygon-clipping.umd.js'

// Electron loads the browser build, Node tests load the same file as CommonJS.
const polygons=clipping.default??globalThis.polygonClipping

// Union before projection. Outer rings and holes have opposite winding.
// Do not snap nearby fields together or replace recesses with a convex hull.
export function mergeFields(fields,perimeter){
 if(!fields.length)return []
 const merged=polygons.union(...fields.map(poly=>[poly.map(({x,z})=>[x,z])]))
 if(perimeter===undefined)return merged
 return perimeter?.length?polygons.intersection(merged,perimeter):[]
}

// An exit's source marker may be outside the mesh. Label the visible part
// using an interior chord, even when the cutout is concave. This point is
// only a label anchor, not a recommended place to fire a flare.
export function exitAnchor(f,perimeter,mines){
 const visible=mergeFields([f.extraction],perimeter)
 if(!visible.length)return
 const fields=mergeFields(mines,perimeter)
 const clear=fields.length?polygons.difference(visible,fields):visible
 let best,width=0
 for(const polygon of clear.length?clear:visible){
  const zs=polygon[0].map(p=>p[1]),min=Math.min(...zs),max=Math.max(...zs)
  const z=(min+max)/2,xs=[]
  for(const ring of polygon)for(let i=1;i<ring.length;i++){
   const [x0,z0]=ring[i-1],[x1,z1]=ring[i]
   if((z0>z)!==(z1>z))xs.push(x0+(x1-x0)*(z-z0)/(z1-z0))
  }
  xs.sort((a,b)=>a-b)
  for(let i=1;i<xs.length;i+=2)if(xs[i]-xs[i-1]>width){
   width=xs[i]-xs[i-1];best={x:(xs[i]+xs[i-1])/2,z,y:f.extraction[0].y}
  }
 }
 return best
}

// Where there is no 3D ground, retain the elevation of the source edge.
// A union vertex can be an intersection rather than an original vertex.
function sourceHeight(x,z,fields){
 let nearest=Infinity,height
 for(const poly of fields)for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dz=b.z-a.z
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)))
  const d=(x-a.x-t*dx)**2+(z-a.z-t*dz)**2
  if(d<nearest){nearest=d;height=a.y+t*(b.y-a.y)}
 }
 return height
}

// The ground is a regular PlaneGeometry. Its triangles meet along u+v=integer.
// Split an edge at every mesh crossing, including diagonals, not at a fixed
// distance. Fine-grid crossings include the coarser overview grid as well.
function crossings(cuts,a,b){
 const lo=Math.min(a,b),hi=Math.max(a,b)
 for(let k=Math.floor(lo)+1;k<hi;k++)cuts.push((k-a)/(b-a))
}
function gridPoint(g,x,z){
 return [(x-g.left)*g.cols/g.width,(g.top-z)*g.rows/g.depth]
}
function terrainPoint(p,grids){
 for(const g of grids){
  const [u,v]=gridPoint(g,p.x,p.z)
  if(u<0||v<0||u>g.cols||v>g.rows)continue
  if(g.base)return {...p,mesh:g.base,u:u/g.cols,v:v/g.rows}
  const span=g.span,cols=g.cols/span
  const i=Math.min(cols-1,Math.floor(u/span)),j=Math.min(g.rows/span-1,Math.floor(v/span))
  return {...p,mesh:g.patches[j*cols+i],u:u/span-i,v:v/span-j}
 }
 return p
}

export function boundaries(fields,grids=[],perimeter){
 const lines=[]
 for(const ring of mergeFields(fields,perimeter).flat()){
  const points=[]
  const vertices=ring.map(([x,z])=>({x,z,y:sourceHeight(x,z,fields)}))
  for(let i=1;i<vertices.length;i++){
   const a=vertices[i-1],b=vertices[i],cuts=[0]
   for(const g of grids){
    const [u,v]=gridPoint(g,a.x,a.z),[x,y]=gridPoint(g,b.x,b.z)
    if(Math.max(u,x)<0||Math.min(u,x)>g.cols||Math.max(v,y)<0||Math.min(v,y)>g.rows)continue
    crossings(cuts,u,x);crossings(cuts,v,y);crossings(cuts,u+v,x+y)
   }
   cuts.sort((s,t)=>s-t)
   for(let k=0;k<cuts.length;k++){
    const t=cuts[k]
    if(k&&t===cuts[k-1])continue
    points.push(terrainPoint({x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),y:a.y+t*(b.y-a.y)},grids))
   }
  }
  lines.push(points)
 }
 return lines
}

// Read the mesh selected for this frame, including stitched patch borders.
// Bilinear interpolation would cut across a ridge along the cell diagonal.
export function onGround(p){
 if(!p.mesh)return p
 const {parameters,attributes,userData}=p.mesh.geometry
 const n=parameters.widthSegments,m=parameters.heightSegments
 if(p.segments===n)return p
 const u=p.u*n,v=p.v*m,col=Math.min(n-1,Math.floor(u)),row=Math.min(m-1,Math.floor(v))
 const i=row*(n+1)+col,a=u-col,b=v-row,y=attributes.position
 const height=j=>userData.missing?.[j]?p.y:y.getY(j)
 const east=height(i+1),south=height(i+n+1)
 p.y=a+b<=1?height(i)*(1-a-b)+east*a+south*b:
  height(i+n+2)*(a+b-1)+south*(1-a)+east*(1-b)
 p.segments=n
 return p
}

function path(lines,xy){
 const area=new Path2D()
 for(const line of lines){
  for(let i=0;i<line.length;i++){
   const [x,y]=xy(onGround(line[i]))
   if(i===0)area.moveTo(x,y)
   else area.lineTo(x,y)
  }
  area.closePath()
 }
 return area
}

// Preselect real model triangles near a field. Pavement is a display mask,
// never a subtraction from the risk data or evidence of a safe route.
function nearFields(pavement,lines){
 const boxes=lines.map(line=>{
  const xs=line.map(p=>p.x),zs=line.map(p=>p.z)
  return {left:Math.min(...xs),right:Math.max(...xs),top:Math.max(...zs),bottom:Math.min(...zs)}
 })
 const overlaps=(x0,x1,z0,z1)=>boxes.some(b=>x1>=b.left&&x0<=b.right&&z1>=b.bottom&&z0<=b.top)
 const points=[]
 for(const {faces:f,x0,x1,z0,z1} of pavement||[]){
  if(!overlaps(x0,x1,z0,z1))continue
  for(let i=0;i<f.length;i+=9){
   const x=f[i],a=f[i+3],b=f[i+6],z=f[i+2],c=f[i+5],d=f[i+8]
   if(!overlaps(Math.min(x,a,b),Math.max(x,a,b),Math.min(z,c,d),Math.max(z,c,d)))continue
   for(let j=i;j<i+9;j+=3)points.push({x:f[j],y:f[j+1],z:f[j+2]})
  }
 }
 return points
}

function stripes(ctx,w,h,gap,color,width){
 ctx.beginPath()
 for(let i=-h;i<w;i+=gap){ctx.moveTo(i,h);ctx.lineTo(i+h,0)}
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
}

const overlays=new WeakMap()
function mineOverlay(ctx,cache,xy,w,h){
 const area=path(cache.lines,xy)
 const {canvas}=ctx
 let buffer=overlays.get(canvas)
 if(!buffer||buffer.width!==canvas.width||buffer.height!==canvas.height){
  buffer=new OffscreenCanvas(canvas.width,canvas.height)
  overlays.set(canvas,buffer)
 }
 const ink=buffer.getContext('2d')
 ink.reset()
 ink.setTransform(ctx.getTransform())
 ink.clip(area)
 ink.fillStyle='rgba(222,30,44,.39)';ink.fillRect(0,0,w,h)
 ink.lineJoin='round'
 ink.lineWidth=3.2;ink.strokeStyle='#ff5961';ink.stroke(area)
 stripes(ink,w,h,10,'rgba(255,146,134,.55)',1.4)
 const paved=new Path2D(),p=cache.roads
 for(let i=0;i<p.length;i+=3){
  const [x,y]=xy(p[i]),[a,b]=xy(p[i+1]),[c,d]=xy(p[i+2])
  if(Math.max(x,a,c)<0||Math.min(x,a,c)>w||Math.max(y,b,d)<0||Math.min(y,b,d)>h)continue
  paved.moveTo(x,y);paved.lineTo(a,b);paved.lineTo(c,d);paved.closePath()
 }
 ink.clip(paved)
 ink.clearRect(0,0,w,h)
 ink.fillStyle='rgba(106,54,0,.16)';ink.fillRect(0,0,w,h)
 stripes(ink,w,h,14,'#ffb246',1.5)
 ink.strokeStyle='#ffb246';ink.lineWidth=3;ink.stroke(area)
 ctx.drawImage(buffer,0,0,w,h)
}

export function drawHazards(ctx,state,xy,w,h,showExit=true){
 const {drawing,cfg}=state
 const {perimeter,pavement}=drawing
 const grids=cfg.three?drawing.mineTerrain:undefined
 const mines=cfg.three&&cfg.mines!==false?state.mines:null
 const flares=cfg.flareZones?state.flares:null
 if(!perimeter?.length||(!mines?.length&&!flares?.length))return
 let cache=drawing.hazards
 if(!cache||cache.grids!==grids||cache.mines!==mines||cache.flares!==flares||cache.pavement!==pavement){
  const lines=boundaries(mines||[],grids,perimeter)
  const exits=(flares||[]).map(f=>f.extraction)
  const snipers=(flares||[]).flatMap(f=>f.sniper)
  // Urban navigation grids can jump to a roof or basement along the road.
  // Use the extract's street elevation when there is no outdoor heightmap.
  const terrain=grids?.[0]?.base?[]:grids
  cache=drawing.hazards={grids,mines,flares,pavement,lines,roads:nearFields(pavement,lines),
   exits:boundaries(exits,terrain,perimeter),snipers:boundaries(snipers,terrain,perimeter),
   triggers:boundaries(snipers,terrain)}
 }
 ctx.save()
 // The map is still transparent beyond the rendered mesh. Keep even
 // antialiased outlines inside its silhouette before adding the backdrop.
 ctx.globalCompositeOperation='source-atop'
 ctx.lineJoin='round'
 if(showExit&&cache.exits.length){
  const exit=path(cache.exits,xy)
  ctx.save();ctx.clip(exit)
  ctx.fillStyle='rgba(0,223,121,.35)';ctx.fillRect(0,0,w,h)
  ctx.lineWidth=6;ctx.strokeStyle='#073a28';ctx.stroke(exit)
  ctx.lineWidth=4;ctx.strokeStyle='#50ffab';ctx.stroke(exit)
  ctx.restore()
 }
 if(cache.lines.length)mineOverlay(ctx,cache,xy,w,h)
 if(cache.snipers.length){
  ctx.save();ctx.clip(path(cache.snipers,xy))
  // Only the original trigger boundary gets a dash. The terrain edge
  // introduced by polygon intersection isn't a sniper threshold.
  const trigger=path(cache.triggers,xy)
  ctx.fillStyle='rgba(255,184,0,.09)';ctx.fillRect(0,0,w,h)
  // Ticks face the risk side of the line, including when zoomed in.
  ctx.setLineDash([2,25]);ctx.strokeStyle='#ffda48';ctx.lineWidth=15;ctx.stroke(trigger)
  ctx.setLineDash([])
  ctx.strokeStyle='#342008';ctx.lineWidth=7;ctx.stroke(trigger)
  ctx.setLineDash([8,5]);ctx.strokeStyle='#ffda48';ctx.lineWidth=5;ctx.stroke(trigger)
  ctx.restore()
 }
 ctx.restore()
}
