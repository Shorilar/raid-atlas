const defaults={world:'F12',mini:'F6',move:'F7',floor:'F9',zoomIn:'F10',zoomOut:'F11',bigger:'Ctrl+F10',smaller:'Ctrl+F11',fade:'Ctrl+Shift+F11',bright:'Ctrl+Shift+F10',ocr:'F4',switch3d:'Ctrl+F8',center:'Ctrl+F9'}
function encode(keys){
 const list=[]
 for(const action of Object.keys(defaults)){
  const parts=(keys[action]||'').split('+'),name=parts.pop()
  const code=/^F([1-9]|1[0-9]|2[0-4])$/.test(name)?111+Number(name.slice(1)):/^[0-9A-Z]$/.test(name)?name.charCodeAt(0):({Home:36,End:35,PageUp:33,PageDown:34,Insert:45,Delete:46})[name]
  const mods=(parts.includes('Ctrl')?1:0)+(parts.includes('Shift')?2:0)+(parts.includes('Alt')?4:0)
  if(code)list.push([action,code,mods].join(':'))
 }
 return list.join(',')||'disabled'
}
module.exports={defaults,encode}
