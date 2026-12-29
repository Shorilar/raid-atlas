export const exitRange=40
export const exitTint=verified=>verified?'#72ff79':'#c4ffdc'

// The SVG plans include shops, streets and rooms not named in the model data.
// EFT uses the opposite sign for X. Keep the surveyed 3D anchor when possible.
export function mapPlaces(places,geo,land){
 const result=[...places]
 for(const {position:[east,z],text:name,bottom,top} of geo.labels||[]){
  const x=-east
  if(!name||places.some(p=>p.name.toLowerCase()===name.toLowerCase()||
     Math.hypot(x-p.x,z-p.z)<(geo.key==='factory'?4:14)))continue
  const i=Math.floor((x-land.x0)/land.step),j=Math.floor((z-land.z0)/land.step)
  const y=i>=0&&i<land.w&&j>=0&&j<land.t?land.y[j*land.w+i]:undefined
  const indoor=['factory','interchange','the-lab','ground-zero'].includes(geo.key)&&bottom!=null
  result.push({name,x,z,y:!indoor&&y>-999?y:undefined,...(indoor?{bottom,top}:{})})
 }
 return result
}

// Outside the viewport a name belongs on the edge, with a bearing and range.
// Use the projected direction for both the flat and tilted views.
export function labelAnchor([x,y],size,distance){
 const m=size/2,dx=x-m,dy=y-m,k=m/Math.max(Math.abs(dx),Math.abs(dy))
 if(k>=1)return {x,y,edge:false,arrow:''}
 if(distance>110)return
 const arrow='→↘↓↙←↖↑↗'[(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]
 return {x:m+dx*k,y:m+dy*k,edge:true,arrow}
}

// Zoom changes the viewport, never the distance at which an exit appears.
export function nearbyExits(exits,pos,project,valid,size){
 const visible=[]
 for(const o of exits){
  const distance=Math.hypot(o.x-pos.x,o.z-pos.z)
  if(distance>exitRange||!valid(o))continue
  const [x,y]=project(o)
  if(x<0||y<0||x>size||y>size)continue
  visible.push({o,x,y,distance})
 }
 return visible.sort((a,b)=>a.distance-b.distance)
}

// Reserve symbols first. Only text can move or be omitted.
export function labelLayout(size){
 const boxes=[]
 function reserve(x,y,rx,ry=rx){boxes.push({x,y,rx,ry})}
 function reserveLine([x,y],[u,v]){
  if(Math.max(x,u)<0||Math.max(y,v)<0||Math.min(x,u)>size||Math.min(y,v)>size)return
  const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/8))
  for(let i=0;i<=n;i++){
   const px=x+(u-x)*i/n,py=y+(v-y)*i/n
   if(px>=0&&py>=0&&px<=size&&py<=size)reserve(px,py,5)
  }
 }
 function place(x,y,width,exit=false,edge=false){
  const rx=width/2,ry=exit?9:8
  if(width>size-8)return
  const clamp=(n,r)=>Math.max(r+4,Math.min(size-r-4,n))
  const cx=clamp(x,rx),cy=clamp(y,ry)
  // Try the anchor, then the nearest gaps between symbols, including narrow gaps.
  let best=Infinity,spot
  const reach=edge?size*.5:Math.min(84,size*.4)
  for(let offset=0;offset<=reach;offset+=3){
   if(offset>best)break
   for(const ty of offset?[cy+offset,cy-offset]:[cy]){
    if(ty<ry+3||ty>size-ry-3)continue
    const row=boxes.filter(b=>Math.abs(ty-b.y)<ry+b.ry+2).sort((a,b)=>(a.x-a.rx)-(b.x-b.rx))
    let left=rx+4
    function gap(right){
     if(right<left)return
     const tx=Math.max(left,Math.min(cx,right))
     if(Math.abs(cx-tx)>reach)return
     if(edge&&Math.min(tx-rx,size-tx-rx,ty-ry,size-ty-ry)>24)return
     const cost=offset+Math.abs(cx-tx)*1.25
     if(cost<best){best=cost;spot=[tx,ty]}
    }
    for(const b of row){
     gap(b.x-b.rx-rx-2)
     left=Math.max(left,b.x+b.rx+rx+2)
    }
    gap(size-rx-4)
   }
  }
  if(spot)reserve(...spot,rx,ry)
  return spot
 }
 return {reserve,reserveLine,place}
}
