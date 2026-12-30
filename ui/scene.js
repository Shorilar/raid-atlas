import * as T from '../node_modules/three/build/three.module.js'
import {environment,forest,forestDetail,water,clipOutline,terrainEdge} from './scenery.js'
let foliage,sun,env
let renderer,scene,active,material,base,models,groundGroup,grid,uniforms
let loaded=new Map(),requests=new Map()
let maskFor
export function resetScene(){
 active=null
 grid=null;loaded=new Map();requests=new Map()
 maskFor=null;uniforms?.footprint.value.dispose()
 const resources=new Set([env?.area,env?.outline,sun?.shadow])
 scene?.traverse(o=>{
  if(o.isInstancedMesh)resources.add(o)
  for(const item of [o.geometry,o.coarse,o.fine,o.material?.map,o.material?.alphaMap,o.material])resources.add(item)
 })
 for(const item of resources)item?.dispose()
 foliage=env=null
 scene=null
}
function surface(d){
 const {w,t,x0,z0,step,y,color}=d
 const tex=new T.DataTexture(color,w,t)
 tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
 const a=Math.min(w,480),b=Math.min(t,480),width=w*step,depth=t*step
 const g=new T.PlaneGeometry(width,depth,a,b)
 g.rotateX(-Math.PI/2);g.translate(x0+width/2,0,-z0-depth/2)
 const v=g.attributes.position
 const missing=new Uint8Array(v.count)
 for(let row=0;row<=b;row++)for(let col=0;col<=a;col++){
  const ix=Math.min(t-1,Math.floor((b-row)*t/b))*w+Math.min(w-1,Math.floor(col*w/a))
  let h=y[ix]
  if(h<-999)for(const delta of [-1,1,w,-w,w+1,-w-1])if(y[ix+delta]>-999){h=y[ix+delta];break}
  const index=row*(a+1)+col
  missing[index]=h<-999
  v.setY(index,missing[index]?0:h-.2)
 }
 g.userData.missing=missing
 return new T.Mesh(g,new T.MeshBasicMaterial({map:tex,alphaTest:.4,side:T.DoubleSide}))
}
// Keep native elevation samples for the close view and share textures across patches.
function groundPatch(tile,u,v,span,stride){
 const {count,size,heights,x0,z0}=tile
 const segments=span/stride,unit=size/count
 const g=new T.PlaneGeometry(span*unit,span*unit,segments,segments)
 g.rotateX(-Math.PI/2)
 g.translate(-x0-size+(u+span/2)*unit,0,-z0-size+(v+span/2)*unit)
 const {position,uv,normal}=g.attributes
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
  const x=u+i*stride,z=v+j*stride,k=z*(count+1)+x,n=j*(segments+1)+i
  // Match coarse edges where a near patch meets the overview.
  let y=heights[k]
  if(stride===1){
   const vertical=i===0||i===segments
   const offset=vertical?z%4:(j===0||j===segments?x%4:0)
   const step=vertical?count+1:1
   if(offset)y=T.MathUtils.lerp(heights[k-offset*step],heights[k+(4-offset)*step],offset/4)
  }
  position.setY(n,y-.08)
  uv.setXY(n,x/count,1-z/count)
  const dx=heights[k-(x>0?1:0)]-heights[k+(x<count?1:0)]
  const dz=heights[k-(z>0?count+1:0)]-heights[k+(z<count?count+1:0)]
  const length=Math.hypot(dx,2*unit,dz)
  normal.setXYZ(n,dx/length,2*unit/length,dz/length)
 }
 return g
}
function groundDetail(center,zoom,mini,radius){
 for(const mesh of groundGroup.children){
  if(!mesh.tile)continue
  const {tile,u,v,span}=mesh
  const d=Math.hypot(center.x-mesh.cx,center.z-mesh.cz)
  const use=zoom>=(mini?.85:1.45)&&d<Math.min(440,radius)+span*tile.size/tile.count*.72
  if(mini)mesh.mini=use
  else mesh.world=use
  if(use&&!mesh.fine)mesh.fine=groundPatch(tile,u,v,span,1)
  mesh.geometry=use?mesh.fine:mesh.coarse
  if(mesh.fine&&!mesh.mini&&!mesh.world){mesh.fine.dispose();mesh.fine=null}
 }
}
async function addGround(target,drawing,land){
 const [tiles,extra]=await Promise.all([window.atlas.call('model',drawing.map,-1),environment(drawing.map).catch(e=>console.warn(e.message))])
 if(scene!==target){extra?.area.dispose();extra?.outline.dispose();return}
 drawing.environment=!!extra
 if(extra){
  env=extra
  foliage=forest(extra.trees)
  groundGroup.add(foliage,water(extra))
  if(tiles.length&&extra.edge?.length)groundGroup.add(terrainEdge(extra,tiles))
  uniforms.area.value=extra.area
  uniforms.bounds.value.set(extra.x0,extra.z0,extra.w,extra.h)
 }
 if(!tiles.length)return
 const nav=document.createElement('canvas')
 if(!extra){
  nav.width=land.w;nav.height=land.t
  nav.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(land.color.buffer),land.w),0,0)
 }
 const loader=new T.TextureLoader()
 const surfaces=await Promise.all(tiles.map(async t=>{
  const {size,count,tex,x0,z0,heights}=t
  if(!/^[\w.-]+\.jpg$/.test(tex))throw Error('Doku adı geçersiz')
  const image=await loader.loadAsync('../data/'+drawing.map+'/model/'+tex)
  image.colorSpace=T.SRGBColorSpace
  image.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy())
  let alpha
  if(extra){
   alpha=extra.outline.clone()
   alpha.offset.set((-x0-size-extra.x0)/extra.w,(z0-extra.z0)/extra.h)
   alpha.repeat.set(size/extra.w,size/extra.h)
  }else{
   const mask=document.createElement('canvas')
   mask.width=mask.height=512
   const ctx=mask.getContext('2d'),scale=512/size
   ctx.fillStyle='#000';ctx.fillRect(0,0,512,512)
   ctx.translate(0,512);ctx.scale(scale,-scale)
   ctx.filter='blur(4px)'
   ctx.drawImage(nav,land.x0+x0+size,land.z0-z0,land.w*land.step,land.t*land.step)
   alpha=new T.CanvasTexture(mask)
  }
  image.repeat.x=-1;image.offset.x=1
  const mat=terrainMaterial(image,alpha,extra?.outline?.isTexture)
  const patches=[],span=Math.min(128,count)
  for(let v=0;v<count;v+=span)for(let u=0;u<count;u+=span){
   const coarse=groundPatch(t,u,v,span,4),mesh=new T.Mesh(coarse,mat)
   mesh.receiveShadow=true
   const cx=-x0-size+(u+span/2)*size/count,cz=z0+size-(v+span/2)*size/count
   patches.push(Object.assign(mesh,{coarse,tile:t,u,v,span,cx,cz}))
  }
  return patches
 }))
 if(scene!==target){for(const o of surfaces.flat()){o.geometry.dispose();o.material.map.dispose();o.material.alphaMap.dispose();o.material.dispose()}return}
 base.visible=false
 drawing.mineTerrain=tiles.map(({x0,z0,count,size},i)=>({
  left:-x0-size,top:z0+size,cols:count,rows:count,width:size,depth:size,
  span:surfaces[i][0].span,patches:surfaces[i]
 }))
 groundGroup.add(...surfaces.flat())
}
// Classify the source ground texture before lighting, so gravel and foliage
// keep a defined border even when a single texel fills several screen pixels.
function terrainMaterial(map,alphaMap,outlined){
 const mat=new T.MeshStandardMaterial({map,alphaMap,alphaTest:outlined?.5:.058,side:T.DoubleSide,roughness:.65,
  polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2})
 mat.onBeforeCompile=shader=>{
  if(outlined)clipOutline(shader)
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 raw=diffuseColor.rgb;
   float brightness=dot(raw,vec3(.25,.6,.15));
   float vegetation=smoothstep(.153,.237,(raw.g-max(.82*raw.r,raw.b))/max(.025,brightness));
   vec3 soil=mix(vec3(.177,.167,.156),vec3(.269,.254,.246),smoothstep(.08,.55,brightness));
   vec3 grass=mix(vec3(.114,.164,.038),vec3(.202,.293,.073),smoothstep(.035,.26,brightness));
   vec2 cell=vMapUv*vec2(textureSize(map,0));
   float grain=fract(52.982*fract(dot(floor(cell*4.),vec2(.06711,.00584))))-.5;
   float fade=1.-smoothstep(.05,.38,length(fwidth(cell)));
   diffuseColor.rgb=mix(mix(soil,grass,vegetation),raw,.095)*(1.+.065*grain*fade);
  `)
 }
 return mat
}
function makeMaterial(){
 const blank=new T.DataTexture(new Uint8Array([255]),1,1,T.RedFormat)
 blank.needsUpdate=true
 uniforms={footprint:{value:blank},rect:{value:new T.Vector4()},isRoom:{value:0},area:{value:null},bounds:{value:new T.Vector4()}}
 const mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.41,metalness:.04,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader='varying vec2 mapPoint;\n'+shader.vertexShader.replace('#include <color_vertex>',`
   #include <color_vertex>
   mapPoint=vec2(position.x,-position.z);
   float lightness=dot(vColor.rgb,vec3(.3,.59,.11));
   vColor.rgb=pow(clamp(mix(vec3(lightness),vColor.rgb,1.32),0.,1.),vec3(.84))*.96+.018;
   vColor.rgb=mix(vColor.rgb/12.92,pow((vColor.rgb+0.055)/1.055,vec3(2.4)),step(vec3(.04045),vColor.rgb));`)
  shader.fragmentShader=`varying vec2 mapPoint;
   uniform vec4 bounds;
   uniform sampler2D area;
   uniform vec4 rect;
   uniform float isRoom;
   uniform sampler2D footprint;
  `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   if(bounds.z>0. && isRoom<.5){
    vec2 uvArea=(mapPoint-bounds.xy)/bounds.zw;
    if(any(lessThan(uvArea,vec2(0.)))||any(greaterThan(uvArea,vec2(1.)))||texture2D(area,uvArea).r<.5) discard;
   }
   if(isRoom>0.5){
    vec2 uvRoom=(mapPoint-rect.xy)/rect.zw;
    if(any(lessThan(uvRoom,vec2(0.)))||any(greaterThan(uvRoom,vec2(1.)))||texture2D(footprint,uvRoom).r<.3) discard;
   }`)
 }
 return mat
}
function floorMask(b){
 uniforms.isRoom.value=b?1:0
 if(!b||maskFor===b)return
 maskFor=b
 const {x0,z0,cell,w,h,mask}=b
 const pixels=Uint8Array.from({length:w*h},(_,i)=>(mask[i>>3]&(1<<(i%8)))?255:0)
 const tex=new T.DataTexture(pixels,w,h,T.RedFormat)
 tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 uniforms.footprint.value.dispose()
 uniforms.footprint.value=tex
 uniforms.rect.value.set(x0,z0,w*cell,h*cell)
}
function fail(target,state,error,redraw){
 if(scene!==target)return
 console.warn(error.message)
 state.drawing.files=0;state.cfg.three=false;redraw()
 window.dispatchEvent(new CustomEvent('unavailable'))
}
async function fill(state,drawing,redraw){
 const target=scene
 try{
  const [{cells,pavement}]=await Promise.all([window.atlas.call('model',drawing.map,-2),addGround(target,drawing,state.land).catch(e=>console.warn(e.message))])
  if(scene!==target)return
  drawing.pavement=pavement
  grid=cells
  for(const cell of cells)cell.distance=Infinity
  await pump(target,state,redraw)
 }catch(e){fail(target,state,e,redraw)}
}
function addGeometry(cell,data,detail){
 if(!data.index.length)return null
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(data.pos,3))
 g.setAttribute('color',new T.BufferAttribute(data.color,3,true))
 g.setIndex(new T.BufferAttribute(data.index,1))
 const mesh=new T.Mesh(g,material)
 mesh.castShadow=mesh.receiveShadow=true
 models.add(mesh)
 if(detail)loaded.set(cell.id,cell)
 return mesh
}
async function pump(target,state,redraw){
 const map=state.drawing.map
 for(let n=0;n<grid.length;n+=24){
  const batch=grid.slice(n,n+24)
  const data=await window.atlas.call('model',map,0,batch.map(v=>v.id))
  if(scene!==target)return
  batch.forEach((cell,i)=>cell.far=addGeometry(cell,data[i],false))
 }
 state.drawing.loaded=true;redraw()
}
// Keep the overview on the GPU and swap only the nearby grid cells to full detail.
async function refine(target,state,redraw){
 if(requests.busy)return
 requests.busy=true
 try{
  while(scene===target){
   const cells=Array.from(requests.values()).filter(c=>!c.near).sort((a,b)=>a.distance-b.distance)
   if(!cells.length)break
   const batch=cells.slice(0,6)
   const data=await window.atlas.call('model',state.drawing.map,1,batch.map(v=>v.id))
   if(scene!==target)return
   batch.forEach((c,i)=>{c.near=addGeometry(c,data[i],true)})
   if(!Array.from(requests.values()).some(c=>!c.near))redraw()
  }
 }catch(e){fail(target,state,e,redraw)}
 finally{if(scene===target)requests.busy=false}
}
function detailAround(state,center,w,h,zoom,room,redraw,mini,geo,pitch){
 if(!grid||!state.drawing.loaded)return
 const halfW=w/(2*zoom),halfH=h/(2*zoom*Math.cos(pitch))
 const visible=[]
 for(const c of grid){
  const dx=c.x-center.x,dz=c.z-center.z
  c.distance=Math.hypot(dx,dz)
  const x=Math.abs(geo.c*dx+geo.s*dz),z=Math.abs(geo.s*dx-geo.c*dz)
  if(room?c.distance<Math.hypot(room.w,room.h)*room.cell/2+52:
    (zoom>=1.45||mini)&&x<halfW+42&&z<halfH+68)visible.push(c)
 }
 const wanted=new Set()
 let budget=mini?2500000:4500000
 for(const c of visible.sort((a,b)=>a.distance-b.distance)){
  if(budget<=0&&c.distance>105&&!room)break
  wanted.add(c);budget-=c.tris
 }
 for(const c of grid){
  if(mini)c.mini=wanted.has(c)
  else c.world=wanted.has(c)
  if(c.world||c.mini)requests.set(c.id,c)
  else requests.delete(c.id)
  if(c.near)c.near.visible=mini?c.mini:c.world
  if(c.far)c.far.visible=!c.near?.visible
 }
 for(const [id,c] of loaded){
  if(requests.has(id))continue
  models.remove(c.near);c.near.geometry.dispose();c.near=null;loaded.delete(id)
 }
 state.drawing.pending=Array.from(requests.values()).some(c=>!c.near)
 if(state.drawing.pending)refine(scene,state,redraw)
}
export function render3D(ctx,state,center,zoom,pitch,redraw,mini,geo){
 const {drawing,land,layer}=state
 if(!renderer){
  renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  renderer.setClearColor(0,0)
  renderer.toneMapping=T.NeutralToneMapping
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
 }
 if(active!==drawing){
  resetScene();active=drawing;scene=new T.Scene()
  drawing.pavement=null
  material=makeMaterial()
  models=new T.Group();groundGroup=new T.Group()
  sun=new T.DirectionalLight(0xffefd9,3.18)
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.055
  sun.shadow.radius=1.5
  sun.shadow.intensity=.67
  const fillLight=new T.DirectionalLight(0xfff8ed,.72)
  fillLight.position.set(.7,.45,.75)
  scene.add(groundGroup,models,sun,sun.target,fillLight,new T.HemisphereLight(0xe3efff,0xb4ac9d,1.95))
  base=surface(land);groundGroup.add(base)
  // Streets and Ground Zero have no detailed terrain tiles. Use the same
  // navigation surface that is rendered there, excluding missing vertices.
  const {width, height:depth, widthSegments:cols, heightSegments:rows}=base.geometry.parameters
  drawing.mineTerrain=[{left:land.x0,top:land.z0+depth,width,depth,cols,rows,base}]
  drawing.loaded=false
  fill(state,drawing,redraw)
 }
 const density=ctx.getTransform().a
 const w=ctx.canvas.width/density,h=ctx.canvas.height/density
 const cam=new T.OrthographicCamera(-w/zoom/2,w/zoom/2,h/zoom/2,-h/zoom/2,1,20000)
 const {c,s}=geo
 cam.position.set(center.x+s*Math.sin(pitch)*5000,(center.y||0)+Math.cos(pitch)*5000,-center.z+c*Math.sin(pitch)*5000)
 cam.rotation.set(-Math.PI/2+pitch,Math.atan2(s,c),0,'YXZ')
 const room=layer?.room
 renderer.toneMappingExposure=room?1.37:1.06
 const radius=Math.hypot(w,h/Math.cos(pitch))/zoom*.5
 detailAround(state,center,w,h,zoom,room,redraw,mini,geo,pitch)
 groundDetail(center,zoom,mini,radius)
 if(foliage){
  foliage.visible=!room&&state.cfg.trees!==false
  if(foliage.visible)forestDetail(foliage,center,zoom)
 }
 sun.castShadow=!layer&&zoom>=1.4&&!!env&&!env.flat
 sun.target.position.set(center.x,center.y||0,-center.z)
 sun.position.set(-420,600,-260).add(sun.target.position)
 if(sun.castShadow){
  const span=Math.max(48,radius+24)
  sun.shadow.bias=-span*.00000065
  Object.assign(sun.shadow.camera,{left:-span,right:span,bottom:-span,top:span,near:1,far:1800})
  sun.shadow.camera.updateProjectionMatrix()
 }
 floorMask(room)
 const ratio=mini?density:Math.max(density,Math.min(2,Math.sqrt(4600000/(w*h))))
 const pw=Math.round(w*ratio),ph=Math.round(h*ratio)
 if(renderer.domElement.width!==pw||renderer.domElement.height!==ph)renderer.setSize(pw,ph,false)
 function paint(blur=false){
  renderer.render(scene,cam)
  ctx.save();ctx.translate(w,0);ctx.scale(-1,1)
  if(blur){ctx.filter='blur(6px)';ctx.globalAlpha=.63}
  ctx.drawImage(renderer.domElement,0,0,w,h);ctx.restore()
 }
 renderer.clippingPlanes=[]
 if(room){
  models.visible=false;paint(true);models.visible=true;groundGroup.visible=false
 }
 if(layer)renderer.clippingPlanes=[new T.Plane(new T.Vector3(0,-1,0),layer.hi),new T.Plane(new T.Vector3(0,1,0),-layer.lo)]
 paint()
 groundGroup.visible=true
}
