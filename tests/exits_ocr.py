from pathlib import Path
import json
import numpy as np
import cv2
from ocr.exits import match,read_frame
from ocr.scanner import Scanner

catalog=json.loads(Path("data/pve.json").read_text(encoding="utf8"))["exits"]
for key,rows in catalog.items():
    for index,row in enumerate(rows):
        assert match('EXFIL 02 '+row['name'],rows)==index,(key,row['name'])
for key,text,expected in [
    ('customs','EXFIL 03 Old Gas Station Gate','Old Gas Station Gate'),
    ('streets','EXFIL 02 Sewer River','Sewer River'),
    ('streets','03 Hasarlı ev','Damaged House'),
    ('streets','EXFIL 04 Klimov Street','Klimov Street (Flare)'),
    ('reserve','D-2','D-2'),
    ('customs','EXFIL 02 ZB-1013','ZB-1013')]:
    i=match(text,catalog[key])
    assert i is not None and catalog[key][i]['name']==expected,(text,i)
assert match('EXFIL 03 ZB-1012',catalog['customs']) is None
assert match('Courtyard closed',catalog['streets']) is None
assert match('TRANSIT03 Transit to Factory',catalog['woods']) is None
assert match('EXFIL 03 Outskirts unavailable',catalog['woods']) is None
scanner=Scanner(720,200,threads=3)
scanner.init_engine()
img=np.full((740,880,3),27,np.uint8)
for i,text in enumerate(['EXFIL 01   Sewer River','EXFIL 02   Klimov Street','EXFIL 03   Damaged House']):
    cv2.putText(img,text,(360,82+i*42),cv2.FONT_HERSHEY_SIMPLEX,.69,(234,234,234),1,cv2.LINE_AA)
hits=read_frame(scanner,img,catalog['streets'])
names=[catalog['streets'][i]['name'] for i in hits]
print(names)
assert set(names)=={'Sewer River','Damaged House','Klimov Street (Flare)'}
img.fill(27)
for i,label in enumerate(['EXFIL01 Friendship Bridge (Co-Op)','EXFIL02 Bridge V-Ex','EXFIL03 Outskirts','EXFIL04 Power Line Passage (Flare)','TRANSIT01 Transit to Factory']):
    cv2.putText(img,label,(365,80+47*i),cv2.FONT_HERSHEY_SIMPLEX,.69,(234,234,234),1,cv2.LINE_AA)
hits=read_frame(scanner,img,catalog['woods'],require_list=True)
assert {catalog['woods'][i]['name'] for i in hits}=={'Factory Gate','Bridge V-Ex','Outskirts','Power Line Passage (Flare)'},hits
print('Woods four exits OK')
