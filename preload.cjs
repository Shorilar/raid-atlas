const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('atlas',{call:(...args)=>ipcRenderer.invoke('atlas',...args),on:f=>ipcRenderer.on('event',(_,event,data)=>f(event,data))})
