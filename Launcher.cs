using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
class Launcher {
 [STAThread]
 static void Main(){
  try {
   string root=AppDomain.CurrentDomain.BaseDirectory;
   string electron=Path.Combine(root,@"node_modules\electron\dist\electron.exe");
   var start=new ProcessStartInfo(electron,"."){WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true};
   start.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
   Process.Start(start);
  } catch(Exception e){MessageBox.Show(e.Message,"Raid Atlas");}
 }
}
