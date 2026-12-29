const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path')
const {parentPort}=require('node:worker_threads')
const {maps}=require('./atlas.cjs')
function load(k){
 if(!Object.hasOwn(maps,k))throw Error('Harita yok')
 const root=path.join(__dirname,'data',k)
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f+'.json')))
 const n=read('nav3d'),{nx,nz,cell,x0,z0}=n
 const size=nx*nz,raw=zlib.inflateSync(fs.readFileSync(path.join(root,'nav3d.bin')))
 if(raw.length!==size+n.n*2)throw Error('Harita boyutu hatalı')
 const off=new Int32Array(size+1),h=new Uint16Array(raw.buffer,raw.byteOffset+size,n.n)
 for(let i=0;i<size;i++)off[i+1]=off[i]+raw[i]
 const height=j=>n.ylo+((h[j]&16383)+.5)*n.bin
 const bld=read('buildings')
 const masks=bld.b.map(b=>Buffer.from(b.m,'base64'))
 function room(b,i,p,lo,hi){
  const step=cell,half=90,w=2*half
  const left=Math.floor((p.x-x0)/step)-half,top=Math.floor((p.z-z0)/step)-half
  const pixels=new Uint8ClampedArray(w*w*4)
  for(let v=0;v<w;v++)for(let u=0;u<w;u++){
   const col=left+u,row=top+v
   if(col<0||row<0||col>=nx||row>=nz)continue
   const x=x0+(col+.5)*step,z=z0+(row+.5)*step
   if(!inside(x,z,b,i))continue
   const c=row*nx+col,at=(v*w+u)*4
   pixels.set([12,21,27,205],at)
   for(let j=off[c];j<off[c+1];j++){
    const y=height(j)
    if(y<lo||y>=hi)continue
    pixels.set(h[j]&16384?[240,170,91,190]:[151,167,169,151],at)
    break
   }
  }
  return {x:x0+left*step,z:z0+top*step,w,step,pixels}
 }
 function inside(x,z,b,i){
  const [a,c,w,t]=b.r
  const u=Math.floor((x-bld.x0)/bld.cell)-a,v=Math.floor((z-bld.z0)/bld.cell)-c
  const idx=v*w+u
  return u>=0&&u<w&&v>=0&&v<t&&(masks[i][idx>>3]&(1<<(idx%8)))
 }
 function floor(pos,detail=true){
  if(!pos)return null
  for(const [i,b] of bld.b.entries()){
   if(!b.lev.length||!inside(pos.x,pos.z,b,i)||pos.y<b.lev[0]-1.2||pos.y>b.top+2.3)continue
   let l=0
   while(l+1<b.lev.length&&pos.y>=b.lev[l+1]+(pos.time?.15:-.45))l++
   const lo=b.lev[l]-.8,hi=(b.lev[l+1]??b.lev[l]+3.8)-.8
   return {name:b.name||'Bina',level:l-(b.g||0),y:b.lev[l],lo,hi,index:i,detail:detail?room(b,i,pos,lo,hi):null}
  }
  return null
 }
 const buildings=new Uint8Array(size)
 for(const [i,b] of bld.b.entries()){
  const [a,c,w,t]=b.r
  for(let j=0;j<w*t;j++)if(masks[i][j>>3]&(1<<(j%8))){
   const col=Math.floor((bld.x0+(a+j%w+.5)*bld.cell-x0)/cell)
   const row=Math.floor((bld.z0+(c+Math.floor(j/w)+.5)*bld.cell-z0)/cell)
   if(col>=0&&col<nx&&row>=0&&row<nz)buildings[row*nx+col]=i+1
  }
 }
 function terrain(layer){
  const step=Math.max(1,Math.ceil(Math.max(nx,nz)/1000))
  const w=Math.ceil(nx/step),t=Math.ceil(nz/step)
  const y=new Float32Array(w*t).fill(-1000),color=new Uint8Array(w*t*4)
  let x1=nx,x2=0,z1=nz,z2=0,lo=Infinity,hi=-Infinity
  for(let row=0;row<nz;row++)for(let col=0;col<nx;col++){
   const c=row*nx+col,j=Math.floor(row/step)*w+Math.floor(col/step)
   for(let i=off[c];i<off[c+1];i++){
    const v=height(i)
    if(layer&&(v<layer.lo||v>layer.hi))continue
    if(v<=y[j])continue
    y[j]=v;lo=Math.min(lo,v);hi=Math.max(hi,v)
    x1=Math.min(x1,col);x2=Math.max(x2,col);z1=Math.min(z1,row);z2=Math.max(z2,row)
   }
  }
  for(let i=0;i<y.length;i++){
   if(y[i]<-999)continue
   const a=i%w,b=Math.floor(i/w),j=Math.min(nz-1,b*step)*nx+Math.min(nx-1,a*step)
   const block=buildings[j],edge=y[i-1]<-999||y[i-w]<-999
   const slope=Math.max(-15,Math.min(15,((y[i-1]??y[i])-y[i])*7))
   const l=15+Math.round(42*(y[i]-lo)/(hi-lo||1)+slope)+(edge?22:0)
   const p=i*4
   color[p]=l+(block?62:16);color[p+1]=l+(block?63:30);color[p+2]=l+(block?59:32);color[p+3]=255
  }
  const walls=[]
  if(!layer&&k!=='labs'&&k!=='factory'){
   for(let z=0;z<nz;z+=step)for(let x=0;x<nx;){
    const id=buildings[z*nx+x],start=x
    x+=step
    if(!id)continue
    while(x<nx&&buildings[z*nx+x]===id)x+=step
    const b=bld.b[id-1],bottom=b.lev[0],top=Math.min(b.top,b.lev.at(-1)+3.5)
    if(top>bottom)walls.push([x0+(start+x)*cell/2,(bottom+top)/2,-z0-(z+step/2)*cell,(x-start)*cell,top-bottom,step*cell])
   }
  }
  return {walls,w,t,x0,z0,step:step*cell,y,color,cx:x0+(x1+x2)*cell/2,cz:z0+(z1+z2)*cell/2,width:(x2-x1)*cell,depth:(z2-z1)*cell}
 }
 const position=([x,y,z])=>({x,y,z})
 const places=read('places')
 if(k==='groundzero')places.push({name:'TerraGroup',x:34,y:29,z:17},{name:'Emercom',x:-156,y:25,z:-84},{name:'AGS',x:-101,y:33,z:276},{name:'Utyos',x:-57,y:30,z:131})
 for(const b of bld.b)if(b.name&&!places.some(p=>p.name===b.name))places.push({name:b.name,x:b.x,y:b.top,z:b.z})
 const rooms=bld.b.map((b,index)=>{
  const [u,v,w,h]=b.r,cell=bld.cell
  return {index,name:b.name||'Bina '+(index+1),x:b.x,z:b.z,lev:b.lev,cut:b.cut,g:b.g||0,y0:b.y0,
   x0:bld.x0+u*cell,z0:bld.z0+v*cell,w,h,cell,mask:new Uint8Array(masks[index])}
 })
 const summary={rooms,places,exits:read('pois').exfils.filter(e=>['shared','pmc'].includes(e.kind)).map(e=>({...position(e.p),name:e.name,note:e.note})),
  spawns:read('spawns').pmc.map(p=>position(p.p)),locks:read('locks').locks.map(l=>({...position(l.p),name:l.key})),
  stairs:read('stairs').flights.map(({x,z,y0,y1})=>({x,z,y0,y1})),loot:read('loot').pts.map(p=>({...position(p.p),name:p.n,kind:p.c,stash:/barrel|ground|stash/.test(p.c)}))}
 function elevation(p){
  const u=Math.floor((p.x-x0)/cell),v=Math.floor((p.z-z0)/cell)
  if(u<0||v<0||u>=nx||v>=nz)return null
  const ix=v*nx+u
  let best=null,diff=1.2
  for(let i=off[ix];i<off[ix+1];i++){
   if(!(h[i]&32768))continue
   const y=height(i),d=Math.abs(y-p.y)
   if(d<diff){diff=d;best=y}
  }
  return best
 }
 function track(p){
  const y=elevation(p)
  return {y,building:floor({...p,y:y??p.y},false)}
 }
 const route=require('./route.cjs').createRouter({nx,nz,x0,z0,cell,off,h,height})
 return {summary,terrain,floor,track,route}
}
if(parentPort){
 let current,key
 parentPort.on('message',({id,map,op,args})=>{
  try{
   if(key!==map){current=load(map);key=map}
   const result=op==='summary'?current.summary:current[op](...args)
   parentPort.postMessage({id,result},op==='terrain'?[result.y.buffer,result.color.buffer]:[])
  }catch(e){parentPort.postMessage({id,error:e.message})}
 })
}
module.exports={load}
