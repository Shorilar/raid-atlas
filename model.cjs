// Caleb Hnatiw map-shapes-2: paired far/near geometry, joined before instancing.
const {parentPort}=require('node:worker_threads'),fs=require('node:fs'),path=require('node:path'),{gunzipSync}=require('node:zlib')
const {maps}=require('./atlas.cjs')
function files(k){
 if(!Object.hasOwn(maps,k))return []
 const root=path.join(__dirname,'data',k,'model')
 try{
  const list=JSON.parse(fs.readFileSync(path.join(root,'high.json')))
  return list.map(({far,near,size,nearSize})=>{
   for(const [name,n] of [[far,size],[near,nearSize]]){
    if(!/^[fgn][\w.-]+\.bin$/.test(name)||fs.statSync(path.join(root,name)).size!==n)throw Error('Eksik model')
   }
   return {far:path.join(root,far),near:path.join(root,near)}
  })
 }catch{return []}
}
const align=x=>(x+3)&~3
function readPart(file,decoder){
 const b=gunzipSync(fs.readFileSync(file)),start=8+b.readUInt32LE(4)
 const h=JSON.parse(b.toString('utf8',8,start))
 const {nv,pl,cl,il}=h
 const vertices=new Uint16Array(nv*4),rgb=new Uint8Array(nv*4)
 if(nv){
  decoder.decodeVertexBuffer(new Uint8Array(vertices.buffer),nv,8,b.subarray(start,start+pl))
  decoder.decodeVertexBuffer(rgb,nv,4,b.subarray(start+align(pl),start+align(pl)+cl))
 }
 let offset=start+align(pl)+align(cl)
 const tail=offset+align(il)
 let vertex=0
 return {h,b,tail,read(pos,color,dest,count,ni,length,m){
  for(let v=0;v<count;v++){
   for(let a=0;a<3;a++){
    pos[(dest+v)*3+a]=m[a]+vertices[vertex*4+a]*m[a+3]
    color[(dest+v)*3+a]=rgb[vertex*4+a]
   }
   vertex++
  }
  if(!length)return null
  const indices=new Uint32Array(ni)
  decoder.decodeIndexBuffer(new Uint8Array(indices.buffer),ni,4,b.subarray(offset,offset+length))
  offset+=length
  return indices
 }}
}
async function instances(file){
 const {MeshoptDecoder:decoder}=await import('./node_modules/three/examples/jsm/libs/meshopt_decoder.module.js')
 await decoder.ready
 const far=readPart(file.far,decoder),near=readPart(file.near,decoder)
 const {meta,n}=far.h
 const t=new Float32Array(far.b.buffer,far.b.byteOffset+far.tail,n*12).slice()
 const category=far.b.subarray(far.tail+n*48)
 const objects=[]
 let instance=0
 for(const m of meta){
  const [base,count,nr,ni,,lr,li,copies]=m.slice(6)
  const pos=new Float32Array(count*3),color=new Uint8Array(count*3)
  const low=far.read(pos,color,0,base,nr,lr,m)
  const high=near.read(pos,color,base,count-base,ni,li,m)||low
  for(let j=0;j<copies;j++,instance++){
   if(!high?.length)continue
   const at=instance*12
   objects.push({pos,color,low,high,base,t,at,cls:category[instance]})
  }
 }
 return objects
}
function combine(objects,detail){
 let points=0,faces=0
 for(const o of objects){
  if(!detail&&(o.cls>2||!o.low))continue
  points+=detail?o.pos.length/3:o.base
  faces+=(detail?o.high:o.low).length
 }
 const pos=new Float32Array(points*3),color=new Uint8Array(points*3)
 const index=points>65535?new Uint32Array(faces):new Uint16Array(faces)
 let v=0,j=0
 for(const o of objects){
  if(!detail&&(o.cls>2||!o.low))continue
  const {t,at,pos:src}=o,indices=detail?o.high:o.low
  const count=detail?src.length:o.base*3
  for(let k=0;k<indices.length;k++)index[j++]=v+indices[k]
  color.set(o.color.subarray(0,count),v*3)
  for(let p=0;p<count;p+=3){
   const x=src[p],y=src[p+1],z=src[p+2],i=v++*3
   for(let axis=0;axis<3;axis++){
    const l=at+axis*3
    pos[i+axis]=(t[l]*x+t[l+1]*y+t[l+2]*z+t[at+9+axis])*(axis===2?-1:1)
   }
  }
 }
 return {pos,color,index}
}
async function decode(file,detail=true){return combine(await instances(file),detail)}
async function build(map){
 const cells=new Map()
 const list=files(map)
 if(!list.length)throw Error('3D verisi eksik')
 for(const file of list)for(const o of await instances(file)){
  const {pos,t,at}=o
  const x=t[at]*pos[0]+t[at+1]*pos[1]+t[at+2]*pos[2]+t[at+9]
  const z=t[at+6]*pos[0]+t[at+7]*pos[1]+t[at+8]*pos[2]+t[at+11]
  const u=Math.floor(x/48),v=Math.floor(z/48),k=u+','+v
  if(!cells.has(k))cells.set(k,{x:u*48+24,z:v*48+24,objects:[],tris:0})
  const cell=cells.get(k)
  cell.objects.push(o);cell.tris+=o.high.length/3
 }
 return Array.from(cells.values())
}
// The scene pack uses this material on paved surfaces, including concrete
// aprons. It is a rendering hint only. Never subtract it from a hazard.
function pavedSurfaces(grid){
 const surfaces=[]
 for(const cell of grid)for(const obj of cell.objects){
  const [r,g,b]=obj.color
  if(r!==150||g!==148||b!==140||obj.cls>2)continue
  const {pos,index}=combine([obj],true)
  const faces=[]
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(let i=0;i<index.length;i+=3){
   const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3
   const u=pos[b]-pos[a],v=pos[b+1]-pos[a+1],w=pos[b+2]-pos[a+2]
   const s=pos[c]-pos[a],t=pos[c+1]-pos[a+1],q=pos[c+2]-pos[a+2]
   const normal=w*s-u*q
   if(Math.abs(normal)<.001||Math.hypot(v*q-w*t,u*t-v*s)>.45*Math.abs(normal))continue
   for(const j of normal>0?[a,b,c]:[a,c,b]){
    const x=pos[j],z=-pos[j+2]
    faces.push(x,pos[j+1],z)
    x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1)
   }
  }
  if(Math.max(x1-x0,z1-z0)>=12)surfaces.push({x0,x1,z0,z1,faces:new Float32Array(faces)})
 }
 return surfaces
}
let active,tiles
if(parentPort)parentPort.on('message',async({map,id,i,batch})=>{
 try{
  if(i===-3){
   if(!Object.hasOwn(maps,map))throw Error('Harita tanınamadı')
   const file=path.join(__dirname,'data',map,'model','environment.json')
   parentPort.postMessage({id,result:fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null})
   return
  }
  if(i===-1){
   const result=require('./ground.cjs')(map)
   parentPort.postMessage({id,result},result.map(t=>t.heights.buffer))
   return
  }
  if(map!==active||!tiles){active=map;tiles=build(map)}
  const grid=await tiles
  if(i===-2){
   const pavement=pavedSurfaces(grid)
   const cells=grid.map(({x,z,tris},id)=>({x,z,tris,id}))
   parentPort.postMessage({id,result:{cells,pavement}},pavement.map(o=>o.faces.buffer))
   return
  }
  const result=batch.map(key=>combine(grid[key].objects,i===1))
  parentPort.postMessage({id,result},result.flatMap(obj=>Object.values(obj).map(a=>a.buffer)))
 }catch(e){parentPort.postMessage({id,error:e.message})}
})
module.exports={files,decode,build,combine,pavedSurfaces}
