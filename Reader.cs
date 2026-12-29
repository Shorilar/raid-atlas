using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Poll only the shortcuts the user configured. Never intercept keyboard input.
partial class Reader {
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder s,int n);
 [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int id);
 static bool Held(int key){return (GetAsyncKeyState(key)&0x8000)!=0;}
 class Binding {public int code,mods; public string name;public bool held;}
 static bool Game(IntPtr h){
  if(h==IntPtr.Zero)return false;
  int pid;GetWindowThreadProcessId(h,out pid);
  StringBuilder title=new StringBuilder(256);
  GetWindowText(h,title,256);
  if(title.ToString().StartsWith("EscapeFromTarkov",StringComparison.OrdinalIgnoreCase)||
     title.ToString().StartsWith("Escape from Tarkov",StringComparison.OrdinalIgnoreCase))return true;
  try{using(var p=Process.GetProcessById(pid))return p.ProcessName.Equals("EscapeFromTarkov",StringComparison.OrdinalIgnoreCase);}catch{return false;}
 }
 static bool Active(int owner){
  var h=GetForegroundWindow();int pid;GetWindowThreadProcessId(h,out pid);
  return pid==owner||Game(h);
 }
 static void Main(string[] args){
  if(args.Length<2)return;
  var keys=new List<Binding>();
  foreach(string part in args[1].Split(',')){
   var fields=part.Split(':');
   if(fields.Length==3)keys.Add(new Binding{name=fields[0],code=int.Parse(fields[1]),mods=int.Parse(fields[2])});
  }
  using(var owner=Process.GetProcessById(int.Parse(args[0]))){
   if(args.Length>2){
    var focus=new Thread(()=>FocusCommands(owner.Id,new IntPtr(long.Parse(args[2]))));
    focus.IsBackground=true;
    focus.Start();
   }
   Console.WriteLine("ready");
   while(!owner.HasExited){
    int mods=(Held(17)?1:0)|(Held(16)?2:0)|(Held(18)?4:0);
    foreach(var k in keys){
     bool down=Held(k.code);
     if(down&&!k.held&&mods==k.mods&&Active(owner.Id))Console.WriteLine(k.name);
     k.held=down;
    }
    Thread.Sleep(12);
   }
  }
 }
}
