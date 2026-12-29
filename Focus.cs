using System;
using System.Threading;
using System.Runtime.InteropServices;

partial class Reader {
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd,int cmd);
 [DllImport("user32.dll")] static extern bool AttachThreadInput(uint from,uint to,bool attach);
 [DllImport("user32.dll")] static extern bool ClipCursor(IntPtr rect);
 [DllImport("user32.dll")] static extern bool GetClipCursor(out Rect rect);
 [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
 [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }

 // Only triggered by an explicit map toggle. Do not keep forcing focus after an Alt+Tab.
 static bool Activate(IntPtr target,IntPtr expected){
  if(GetForegroundWindow()==target)return true;
  if(GetForegroundWindow()!=expected)return false;
  if(IsIconic(target))ShowWindowAsync(target,9);
  SetForegroundWindow(target);
  for(int i=0;i<5 && GetForegroundWindow()!=target;i++)Thread.Sleep(8);
  if(GetForegroundWindow()==expected){
   int pid;
   uint self=GetCurrentThreadId(), other=GetWindowThreadProcessId(expected,out pid);
   if(other!=0 && other!=self && AttachThreadInput(self,other,true)){
    try{if(GetForegroundWindow()==expected)SetForegroundWindow(target);}
    finally{AttachThreadInput(self,other,false);}
   }
  }
  for(int i=0;i<8 && GetForegroundWindow()!=target;i++)Thread.Sleep(8);
  return GetForegroundWindow()==target;
 }
 static void FocusCommands(int owner,IntPtr atlas){
  int id;
  GetWindowThreadProcessId(atlas,out id);
  if(id!=owner)return;
  IntPtr game=IntPtr.Zero;
  int gamePid=0;
  string command;
  while((command=Console.ReadLine())!=null){
   var fg=GetForegroundWindow();
   if(command=="prepare"){
    game=fg!=atlas && Game(fg)?fg:IntPtr.Zero;
    if(game!=IntPtr.Zero)GetWindowThreadProcessId(game,out gamePid);
    Console.WriteLine(game==IntPtr.Zero?"prepared":"preparedGame");
   }else if(command=="focus"){
    bool ok=fg==atlas || ((fg==game || Game(fg)) && Activate(atlas,fg));
    if(ok && game!=IntPtr.Zero){
     Thread.Sleep(30);
     Rect clip;
     if(GetForegroundWindow()==atlas && GetClipCursor(out clip) &&
        (clip.Right-clip.Left<=8 || clip.Bottom-clip.Top<=8))ClipCursor(IntPtr.Zero);
    }
    Console.WriteLine(GetForegroundWindow()==atlas?"focused":"unfocused");
   }else if(command=="return"){
    if(fg==atlas && game!=IntPtr.Zero && GetWindowThreadProcessId(game,out id)!=0 && id==gamePid && Game(game))
     Activate(game,atlas);
    if(game!=IntPtr.Zero && GetForegroundWindow()==game){
     // SW_SHOWMINNOACTIVE keeps the restored game active during minimization.
     ShowWindowAsync(atlas,7);
     Thread.Sleep(100);
    }
    Console.WriteLine(game!=IntPtr.Zero && GetForegroundWindow()==game?"returnedGame":"returned");
    game=IntPtr.Zero;
   }
  }
 }
}
