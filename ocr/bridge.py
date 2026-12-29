"""Local TarkovFiyat adapter. Sends item IDs and physical label bounds, never pixels."""
from pathlib import Path
from types import SimpleNamespace
import json, sys, time, threading
from . import windows
from .matcher import Matcher
from .auto import AutoWatcher
from .scanner import Scanner

output_lock = threading.Lock()

def emit(*args):
    with output_lock:
        print(*args, flush=True)

def catalog(mode):
    rows = json.loads(Path("data", mode + ".json").read_text(encoding="utf8"))["items"]
    return Matcher({r["id"]:SimpleNamespace(id=r["id"],name=r["name"],short=r.get("short"),
        names={"tr":(r.get("tr"),r.get("shortTr"))}, last_low=r["price"],avg24=r["avg"],base_price=0,
        has_price=bool(r["price"] or r["avg"] or r.get("best"))) for r in rows},langs=("en","tr"))

def report(r):
    if not r.confident or not r.label_box:
        emit("hide")
    else:
        emit("item", r.item_id, *map(int, r.label_box), *map(int, r.cursor))

def main():
    windows.set_dpi_awareness()
    mode=sys.argv[1]
    matcher=catalog(mode)
    engine=Scanner(720,200,threads=3)
    engine.init_engine()
    tips=json.loads(Path("ocr/tips.json").read_text())
    engine.tips.load_dict(tips)
    if "--test" in sys.argv:
        import numpy as np, cv2
        for text in ("Graphics card","Factory emergency exit key","Bolts"):
            img=np.full((1080,1920,3),22,np.uint8)
            cv2.putText(img,text,(935,503),cv2.FONT_HERSHEY_SIMPLEX,.56,(225,225,225),1,cv2.LINE_AA)
            cv2.putText(img,"LEDX",(1120,565),cv2.FONT_HERSHEY_SIMPLEX,.54,(190,190,190),1)
            r=engine.scan_image(img,923,518,matcher)
            if text=="Bolts":
                assert not engine.scan_image(img,910,535,matcher).ok
            print(text,r.kind,r.matched_text,r.score,r.ambiguous,r.error,[l.text for l in r.lines])
            report(r)
            assert r.item_id==matcher.match_line(text).item_id and not r.ambiguous
        for text in ("5.56x45mm M855A1","5.56x45mm M855","7.62x51mm M80","5.45x39mm BP gs",
                     "9x19mm AP 6.3","5.56x45mm M995","AFAK tactical individual first aid kit"):
            img=np.full((1080,1920,3),42,np.uint8)
            w=cv2.getTextSize(text,cv2.FONT_HERSHEY_SIMPLEX,.52,1)[0][0]
            cv2.rectangle(img,(900,500),(930+w,537),(0,0,0),-1)
            cv2.putText(img,text,(915,524),cv2.FONT_HERSHEY_SIMPLEX,.52,(180,175,160),1,cv2.LINE_AA)
            cv2.putText(img,"400/400",(836,536),cv2.FONT_HERSHEY_SIMPLEX,.42,(0,80,255),1)
            r=engine.scan_image(img,890,540,matcher)
            assert r.confident and r.item_id==matcher.match_line(text).item_id, (text,r.matched_text)
            assert r.label_box[:2]==(899,499)
            print("Label OK",r.matched_text)
        return
    from . import exits
    from queue import SimpleQueue
    game=windows.GameWindow()
    requests=SimpleQueue()
    extraction=json.loads(Path('data',mode+'.json').read_text(encoding='utf8')).get('exits',{})
    raid=completed=None
    prices=False
    threading.Thread(target=exits.poll,args=(lambda:raid, lambda *args:requests.put(args),lambda:completed),daemon=True).start()
    mask=None
    def receive_bounds():
        nonlocal mask, raid, prices, completed
        for line in sys.stdin:
            if line.startswith('opening '):
                stamp,filename=json.loads(line[8:])
                if raid and raid[0]==stamp:
                    requests.put((raid,filename,None))
                continue
            fields=line.split()
            if len(fields)==5 and fields[0]=='config':
                prices=fields[1]=='1'
                current=(fields[2],fields[3]) if fields[2]!='0' else None
                raid=current if current and fields[4]=='1' and fields[3] in extraction else None
                if completed!=raid: completed=None
                continue
            mask=tuple(map(int,fields)) if len(fields)==4 else None
    threading.Thread(target=receive_bounds,daemon=True).start()
    watcher=AutoWatcher(engine,get_cursor=windows.get_cursor_pos,on_result=report,
        on_hide=lambda:emit("hide"),game_state=game.state,cursor_visible=windows.cursor_visible,
        mask_rect=lambda:mask)
    watcher.early_rate=tips.get("erken",0.5)
    emit("ready")
    while True:
        if not requests.empty():
            r,t,auto=requests.get()
            if r!=raid or (auto is not None and time.monotonic()-t>3): continue
            watcher.reset(hide=True)
            try:
                if auto is None:
                    hits=exits.opening_shot(engine,t,extraction[r[1]])
                else:
                    hits=exits.scan(engine,game,extraction[r[1]],t,lambda:r==raid,auto)
            except Exception:
                hits=[]
            if r==raid:
                if len(hits)>=3: completed=r
                if hits or auto is False or (auto and completed!=r):
                    emit('exits',r[0],r[1],*hits)
        elif prices:
            time.sleep(max(.01,watcher.step(matcher)))
        else:
            watcher.reset(hide=True)
            time.sleep(.05)
if __name__=="__main__":
    main()

