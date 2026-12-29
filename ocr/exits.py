"""Read the visible extraction list at raid start or after a double O. No screenshots are saved."""
import re, time, unicodedata
from difflib import SequenceMatcher
from . import windows

def norm(text):
    text = unicodedata.normalize("NFKD", text.casefold().replace("ı", "i"))
    return re.sub("[^a-z0-9]", "", text)

def match(text, exits):
    if re.search(r"\b(closed|unavailable|kapalı|disabled)\b|^\s*(?:transit|geçiş)",text,re.I):
        return None
    text = re.sub(r"[\s?]*[0-9?]{1,2}:[0-9?]{2}(?::[0-9?]{2})?\s*$", "", text)
    text = re.sub(r"^\s*(?:(?:EXFIL|EXIT|ÇIKIŞ)\s*)?(?:0?\d{1,2}[\s.:_-]+)?", "", text,flags=re.I)
    text = norm(text)
    canonical=[i for i,e in enumerate(exits) if norm(e.get("name",""))==text]
    if text and len(canonical)==1:
        return canonical[0]
    scores=[]
    for i, entry in enumerate(exits):
        best=0
        for alias in entry["aliases"]:
            label=norm(re.sub(r"\s*\(.*?\)","",alias))
            if not label: continue
            if text==label:
                best=1
                break
            if len(label)>=5 and label in text and not label[-1].isdigit():
                best=max(best,.92)
            elif len(label)>=8 and not any(c.isdigit() for c in label):
                best=max(best,SequenceMatcher(None,label,text).ratio())
        scores.append((best,i))
    scores.sort(reverse=True)
    if not scores or scores[0][0]<.88 or len(scores)>1 and scores[0][0]-scores[1][0]<.065:
        return None
    return scores[0][1]

def read_frame(engine,img,exits,require_list=False):
    import numpy as np
    lines=engine.ocr(img,upscale=max(1,min(1.65,1000/img.shape[1])))
    if require_list and not any(re.search(r"(?:EXFIL|EXIT|ÇIKIŞ)\s*\d",l.text,re.I) for l in lines):
        return set()
    result=set()
    for line in lines:
        if line.conf < .68: continue
        i=match(line.text,exits)
        if i is None: continue
        x,y,r,b=map(int,line.box)
        roi=img[max(0,y):b,max(0,x):r]
        if not roi.size: continue
        # Red, unavailable entries should never be proposed as a normal exit.
        red=roi[:,:,2].astype(np.int16)
        if np.mean((red>125)&(red>roi[:,:,1]*1.55)&(red>roi[:,:,0]*1.55))>.09: continue
        result.add(i)
    return result

class StartupScan:
    delays = (0, 3, 7, 12, 20, 30, 43, 58)

    def __init__(self):
        self.raid = None

    def due(self, raid, now, foreground):
        if self.raid != raid:
            self.raid, self.start, self.index = raid, now, 0
        if not raid or not foreground or self.index == len(self.delays):
            return False
        elapsed = now-self.start
        if elapsed < self.delays[self.index] or elapsed > 63:
            return False
        while self.index < len(self.delays) and elapsed >= self.delays[self.index]:
            self.index += 1
        return True


def poll(config, trigger, completed):
    game = windows.GameWindow()
    startup = StartupScan()
    down = False
    last = 0
    while True:
        raid = config()
        now = time.monotonic()
        if raid != startup.raid:
            last = 0
            down = False
        foreground = bool(raid and game.state(windows.get_cursor_pos()) == "oyun")
        held = foreground and bool(windows.user32.GetAsyncKeyState(0x4F) & 0x8000)
        if startup.due(raid, now, foreground) and (now-startup.start<=12 or completed()!=raid):
            trigger(raid, now, True)
        if held and not down:
            if .045 < now-last < .6:
                trigger(raid, now, False)
                last = 0
            else:
                last = now
        down = held
        time.sleep(.015 if foreground else .12)


def opening_shot(engine,filename,exits):
    """Read only the extraction HUD from a game screenshot of this raid."""
    import cv2, numpy as np
    img=cv2.imdecode(np.fromfile(filename,dtype=np.uint8),cv2.IMREAD_COLOR)
    if img is None:return []
    h,w=img.shape[:2]
    crop=img[:int(h*.78),-int(min(w*.55,h*.91)):]
    return sorted(read_frame(engine,crop,exits,require_list=True))

def scan(engine,game,exits,when,valid,auto=False):
    found=set()
    for delay in ((0,.65,1.55) if auto else (.5,1.25,2.1)):
        time.sleep(max(0,when+delay-time.monotonic()))
        if not valid() or game.state(windows.get_cursor_pos())!="oyun": break
        rect=windows.wt.RECT()
        if not windows.user32.GetWindowRect(windows.user32.GetForegroundWindow(),windows.ctypes.byref(rect)): break
        width,height=rect.right-rect.left,rect.bottom-rect.top
        if width<640 or height<400: break
        w=int(min(width*.55,height*.91))
        img=engine.grab_rect(rect.right-w,rect.top,w,int(height*.78))
        seen=read_frame(engine,img,exits)
        if len(seen)>=3 and seen==found: break
        found.update(seen)
    return sorted(found)

