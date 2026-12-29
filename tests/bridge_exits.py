"""In-memory raid. No desktop capture or physical keys required."""
import io, sys, threading, time
from types import SimpleNamespace
import cv2
import numpy as np
from ocr import bridge, windows

def bounds(hwnd, ref):
    ref._obj.right, ref._obj.bottom = 1920,1080
    return True

img=np.full((842,982,3),27,np.uint8)
for i,text in enumerate(["EXFIL 01 Sewer River","EXFIL 02 Damaged House"]):
    cv2.putText(img,text,(490,95+46*i),cv2.FONT_HERSHEY_SIMPLEX,.73,(234,234,234),1,cv2.LINE_AA)
bridge.Scanner.grab_rect=lambda *args:img
windows.GameWindow=lambda:SimpleNamespace(state=lambda pos:'oyun')
windows.get_cursor_pos=lambda:(960,540)
windows.cursor_visible=lambda:False
windows.set_dpi_awareness=lambda:None
windows.user32=SimpleNamespace(GetAsyncKeyState=lambda k:0,
                              GetWindowRect=bounds,GetForegroundWindow=lambda:1)
sys.argv=["ocr.bridge","pve"]
sys.stdin=io.StringIO("config 0 12345 streets 1\n")
seen=set()
def capture(*args,**kwargs):
    line=" ".join(map(str,args))
    if line.startswith('exits 12345 streets ') and len(line.split())==5:
        seen.add('exits')
bridge.emit=capture
threading.Thread(target=bridge.main,daemon=True).start()
for _ in range(160):
    time.sleep(.05)
    if seen: break
assert seen=={'exits'},seen
print('Automatic startup OCR OK')

