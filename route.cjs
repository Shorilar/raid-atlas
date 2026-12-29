// Weighted A* over individual walkable surfaces. A column may contain several floors.
function push(heap,item){
 let i=heap.length
 while(i){
  const parent=(i-1)>>1
  if(heap[parent].score<=item.score)break
  heap[i]=heap[parent];i=parent
 }
 heap[i]=item
}
function pop(heap){
 const first=heap[0],last=heap.pop()
 if(heap.length){
  let i=0
  while(2*i+1<heap.length){
   let k=2*i+1
   if(k+1<heap.length&&heap[k+1].score<heap[k].score)k++
   if(heap[k].score>=last.score)break
   heap[i]=heap[k];i=k
  }
  heap[i]=last
 }
 return first
}
function createRouter({nx,nz,x0,z0,cell,off,h,height}){
 const position=node=>({x:x0+(node.x+.5)*cell,z:z0+(node.z+.5)*cell,y:height(node.i)})
 function snap(p){
  const u=Math.floor((p.x-x0)/cell),v=Math.floor((p.z-z0)/cell),r=Math.ceil(5/cell)
  let best=null,score=Infinity
  for(let z=Math.max(0,v-r);z<=Math.min(nz-1,v+r);z++)for(let x=Math.max(0,u-r);x<=Math.min(nx-1,u+r);x++){
   const col=z*nx+x
   for(let i=off[col];i<off[col+1];i++){
    if(!(h[i]&32768))continue
    const d=Math.hypot(x0+(x+.5)*cell-p.x,z0+(z+.5)*cell-p.z)
    const dy=Number.isFinite(p.y)?Math.abs(height(i)-p.y):0
    if(d<=5&&dy<6&&d+dy*2<score){score=d+dy*2;best={i,x,z}}
   }
  }
  return best
 }
 function pass(col,y){
  for(let i=off[col];i<off[col+1];i++)if(h[i]&32768&&Math.abs(height(i)-y)<=.65)return true
  return false
 }
 function search(start,end,limit){
  if(!start||!end)return
  const heap=[],cost=new Map([[start.i,0]])
  push(heap,{...start,g:0,score:0})
  let remaining=120000
  while(heap.length&&remaining-->0&&limit.left-->0){
   const node=pop(heap)
   if(node.g!==cost.get(node.i))continue
   if(node.i===end.i){
    const path=[]
    let next=null
    for(let n=node;n;n=n.parent){
     const prev=n.parent
     if(!next||!prev||next.x+prev.x!==2*n.x||next.z+prev.z!==2*n.z||
        Math.abs(height(next.i)+height(prev.i)-2*height(n.i))>.25)path.push(position(n))
     next=n
    }
    return path.reverse()
   }
   const y=height(node.i)
   for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
    const x=node.x+dx,z=node.z+dz
    if(x<0||z<0||x>=nx||z>=nz||(!dx&&!dz))continue
    const col=z*nx+x
    if(dx&&dz&&(!pass(col-dx,y)||!pass(col-dz*nx,y)))continue
    for(let i=off[col];i<off[col+1];i++){
     if(!(h[i]&32768))continue
     const dy=Math.abs(height(i)-y)
     if(dy>.65)continue
     const g=node.g+(dx&&dz?Math.SQRT2:1)+dy/cell*.45
     if((cost.get(i)??Infinity)<=g)continue
     cost.set(i,g)
     push(heap,{i,x,z,g,score:g+1.22*Math.hypot(x-end.x,z-end.z),parent:node})
    }
   }
  }
 }
 return points=>{
  const nodes=points.map(snap),limit={left:320000}
  return points.slice(1).map((b,i)=>{
   const path=search(nodes[i],nodes[i+1],limit)
   return {path:[points[i],...(path||[]),b],direct:!path}
  })
 }
}
module.exports={createRouter}
