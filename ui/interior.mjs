export function roomLayer(room,i){
 return {room,index:room.index,name:room.name,level:i-room.g,y:room.lev[i],
  lo:i?room.cut[i-1]:room.y0,hi:room.cut[i]}
}
export function roomContains(room,p){
 const {x0,z0,cell,w,h,mask}=room
 const a=Math.floor((p.x-x0)/cell),b=Math.floor((p.z-z0)/cell),i=b*w+a
 return a>=0&&b>=0&&a<w&&b<h&&!!(mask[i>>3]&(1<<(i%8)))
}
export function commonFloor(rooms,points){
 if(!points.length)return
 for(const room of rooms){
  if(!points.every(p=>roomContains(room,p)))continue
  for(let i=0;i<room.lev.length;i++){
   const level=roomLayer(room,i)
   if(points.every(p=>p.y>=level.lo&&p.y<level.hi))return level
  }
 }
}
export function roomCamera(layer,width,height){
 const {room:r}=layer
 const horizontal=r.w>=r.h
 const angle=horizontal?.15:-Math.PI/2+.29
 const c=Math.cos(angle),s=Math.sin(angle)
 let minU=Infinity,minV=Infinity,maxU=-Infinity,maxV=-Infinity
 for(let i=0;i<r.w*r.h;i++){
  if(!(r.mask[i>>3]&(1<<(i%8))))continue
  const x=r.x0+((i%r.w)+.5)*r.cell,z=r.z0+(Math.floor(i/r.w)+.5)*r.cell
  const u=-c*x-s*z,v=s*x-c*z
  minU=Math.min(minU,u);minV=Math.min(minV,v);maxU=Math.max(maxU,u);maxV=Math.max(maxV,v)
 }
 if(!Number.isFinite(minU))return {x:r.x,z:r.z,y:layer.y+1,zoom:5,c,s}
 const zoom=Math.min(34,width/(maxU-minU+3),height/((maxV-minV)*.72+5))
 const u=(minU+maxU)/2,v=(minV+maxV)/2
 return {x:-c*u+s*v,z:-s*u-c*v,y:layer.y+1,zoom,c,s}
}
