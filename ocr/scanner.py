"""İmlecin etrafının ekran görüntüsünü alır, OCR yapar ve en yakındaki item ismini bulur.

Oyuna hiçbir şekilde dokunmaz (bellek okuma / enjeksiyon yok); sadece ekranın bir parçasını okur.

Akış:
 1. İmlecin etrafı yakalanır, yazı kutuları bulunur (hızlı), sadece imlece en yakın kutular okunur.
 2. Yan yana ya da alt alta (iki satıra bölünmüş) yazılar birleştirilerek de denenir.
 3. İsim balonu henüz çıkmadıysa ekran değişene kadar kısa süre beklenip tekrar bakılır.
 4. Renk/sürüm varyantı okunamadıysa tahmin yapılmaz, varyantların hepsi gösterilir.
"""
from __future__ import annotations

import logging
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Optional

import numpy as np

from .matcher import MAX_VARIANTS

log = logging.getLogger(__name__)

ACCEPT_SCORE = 60.0       # mesafe cezası dahil toplam skor alt sınırı
NAME_GOOD = 80.0          # toplam skor bu ve üstüyse ...
MATCH_GOOD = 90.0         # ... ve isim benzerliği bu ve üstüyse beklemeye gerek yok
MATCH_MIN = 84.0          # isim benzerliği alt sınırı (tek parça yazı)
MATCH_MIN_MERGED = 90.0   # birleştirilmiş yazılar için daha sıkı (yan yana etiketler karışmasın)
CELL_1080 = 63            # 1080p'de envanter hücresi ~63 px
FIRST_BOXES = 3           # geniş alanda önce okunan (imlece en yakın) yazı sayısı
DET_SCALE_TARGET = 1.1    # 2K/4K'da yazı kutuları 1080p'ye yakın ölçekte aranır
SHORT_WAIT = 0.3          # balon okunmuş ama belirsizse ekranın değişmesi için kısa bekleme (sn)
MAX_BOXES = 10            # imlece en yakın kaç yazı kutusu okunsun


@dataclass
class OcrLine:
    text: str
    conf: float
    box: tuple          # (x0, y0, x1, y1) ekran koordinatı


@dataclass
class ScanResult:
    ok: bool
    item_id: Optional[str] = None
    lang: str = "en"
    kind: str = ""
    score: float = 0.0
    ambiguous: bool = False
    guess: bool = False             # kısa isimden tahmin
    variants: list = field(default_factory=list)   # varyant ayırt edilemediyse [(id, dil), ...]
    matched_text: str = ""
    lines: list = field(default_factory=list)
    cursor: tuple = (0, 0)
    monitor: tuple = (0, 0, 1920, 1080)      # sol, üst, genişlik, yükseklik
    scale: float = 1.0
    elapsed_ms: int = 0
    passes: int = 0
    error: str = ""
    wait_ms: int = 0                # otomatik modda: imleç durduktan kart çıkana kadar geçen süre
    label_box: Optional[tuple] = None  # physical screen pixels, left/top/right/bottom

    @property
    def confident(self):
        return (self.ok and self.kind == "name" and self.score >= 88
                and not (self.variants or self.guess or self.ambiguous))


@dataclass
class _Best:
    score: float
    match: object
    line: OcrLine
    dist: float
    cut: bool = False       # yazı ekran/kırpma kenarında kesik (eksik okunmuş olabilir)
    merged: bool = False    # birden çok yazı parçası birleştirilerek bulundu


class TipGeometry:
    """Başarılı taramalardan isim balonunun imlece göre nerede çıktığını öğrenir (1080p ölçeğinde).

    Öğrendikten sonra önce sadece o dar yatay şerit okunur (çok daha az piksel); olmazsa geniş alana dönülür.
    Şerit imlecin iki yanını da kapsar: stash ekranın sağında olduğu için uzun isimlerin balonu çoğu zaman
    imlecin soluna açılır, yüksekliği ise aynı kalır. Ekranın altında balon yukarı açılır: o da ayrıca öğrenilir.
    Arada bir başka yazıdan (pazar/trader listesi gibi) gelen tutarsız gözlemler şeridi kapatmaz, ayıklanır.
    """
    MIN_OBS = 1
    KEEP = 12
    Y_TOL = 12.0              # aynı şeritten sayılan gözlemlerin üst kenar farkı (1080p px)

    def __init__(self):
        from collections import deque
        self._deque = deque
        self.obs: dict[str, object] = {}
        self.learned = 0
        self.last_side: Optional[str] = None      # son şeridin dikey yönü: 'D' / 'U' / 'M'

    @staticmethod
    def side_of(r: tuple) -> str:
        rx0, ry0, rx1, ry1 = r
        h = "R" if rx0 >= -40 else "L"
        v = "D" if ry0 >= -12 else ("U" if ry1 <= 12 else "M")
        return h + v

    def learn(self, box: tuple, cursor: tuple, scale: float, missed_strip: Optional[tuple] = None) -> None:
        """missed_strip: bu taramada denenip ıskalanan dar şerit (ekran koordinatı)."""
        s = max(scale, 0.5)
        cx, cy = cursor
        r = ((box[0] - cx) / s, (box[1] - cy) / s, (box[2] - cx) / s, (box[3] - cy) / s)
        if not (6 <= r[3] - r[1] <= 90) or r[2] - r[0] < 10:
            return
        if r[0] - 2 <= 0 <= r[2] + 2 and r[1] - 2 <= 0 <= r[3] + 2:
            return          # imleç yazının üstünde: oyunun isim balonu imleci örtmez, bu başka bir yazı
        side = self.side_of(r)
        stale = False
        if missed_strip is not None and side[1] == self.last_side:
            sx, sy, sw, sh = missed_strip
            stale = not (box[1] >= sy - 2 and box[3] <= sy + sh + 2)
        if stale:
            # eski bilgi tutmadı (çözünürlük/arayüz değişmiş olabilir): bu yöndeki gözlemleri baştan öğren
            for k in [k for k in self.obs if k[1] == side[1]]:
                del self.obs[k]
        dq = self.obs.get(side)
        if dq is None:
            dq = self.obs[side] = self._deque(maxlen=self.KEEP)
        dq.append(r)
        self.learned += 1

    def _band(self, v: str, cursor: tuple, rect: tuple, scale: float) -> Optional[tuple]:
        obs = [r for side, dq in self.obs.items() if side[1] == v for r in dq]
        if len(obs) < self.MIN_OBS:
            return None
        ys = sorted(r[1] for r in obs)
        mid = ys[len(ys) // 2]
        inl = [r for r in obs if abs(r[1] - mid) <= self.Y_TOL]
        if len(inl) < max(self.MIN_OBS, (len(obs) + 1) // 2):
            return None                     # tutarlı bir çoğunluk yok: şerit kullanma
        hs = sorted(r[3] - r[1] for r in inl)
        lh = min(40.0, max(10.0, hs[len(hs) // 2]))
        s = max(scale, 0.5)
        cx, cy = cursor
        left, top, w, h = rect
        y0 = cy + (min(r[1] for r in inl) - 0.5 * lh) * s
        y1 = cy + (max(r[3] for r in inl) + 1.6 * lh) * s
        if (v == "D" and cy + max(r[3] for r in inl) * s > top + h) or \
                (v == "U" and cy + min(r[1] for r in inl) * s < top):
            return None                     # balon bu tarafa sığmaz (ekran kenarı): oyun öbür tarafa açar
        y0, y1 = max(y0, top), min(y1, top + h)
        if y1 - y0 < lh * s or w < 120 * s:
            return None
        return int(left), int(y0), int(w), int(y1 - y0)

    def strip(self, cursor: tuple, rect: tuple, scale: float) -> Optional[tuple]:
        """Önce okunacak dar alan (ekran koordinatı, rect'in içinde) ya da None."""
        counts: dict = {}
        for side, dq in self.obs.items():
            counts[side[1]] = counts.get(side[1], 0) + len(dq)
        order = sorted(counts, key=lambda v: (v == "M", -counts[v]))
        for v in order:
            reg = self._band(v, cursor, rect, scale)
            if reg is not None:
                self.last_side = v
                return reg
        self.last_side = None
        return None

    def to_dict(self) -> dict:
        return {side: [list(map(lambda v: round(v, 1), r)) for r in dq] for side, dq in self.obs.items()}

    def load_dict(self, data: dict) -> None:
        for side, rows in (data or {}).items():
            if side in ("RD", "RU", "RM", "LD", "LU", "LM") and isinstance(rows, list):
                dq = self._deque(maxlen=self.KEEP)
                for r in rows[-self.KEEP:]:
                    if isinstance(r, list) and len(r) == 4:
                        rr = tuple(float(v) for v in r)
                        if not (rr[0] - 2 <= 0 <= rr[2] + 2 and rr[1] - 2 <= 0 <= rr[3] + 2):
                            dq.append(rr)
                if dq:
                    self.obs[side] = dq


@dataclass
class _Read:
    img: object
    lines: list
    name: Optional[_Best]
    short: Optional[_Best]
    passes: int
    strip: Optional[tuple] = None       # denenen dar şerit (ekran koordinatı)
    strip_hit: bool = False
    label_box: Optional[tuple] = None


def open_mss():
    """mss 10+ 'MSS' sınıfını, eski sürümler 'mss()' fonksiyonunu kullanır."""
    import mss
    factory = getattr(mss, "MSS", None) or mss.mss
    return factory()


def rect_distance(px: float, py: float, box: tuple) -> float:
    x0, y0, x1, y1 = box
    dx = max(x0 - px, 0.0, px - x1)
    dy = max(y0 - py, 0.0, py - y1)
    return (dx * dx + dy * dy) ** 0.5


def _union(a: tuple, b: tuple) -> tuple:
    return (min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))


def joinable(abox: tuple, bbox: tuple, a_long: bool = True) -> bool:
    """b kutusu, a'nın aynı satırdaki devamı ya da (a uzunsa) alt satıra kaymış devamı olabilir mi?"""
    ah = abox[3] - abox[1]
    bh = bbox[3] - bbox[1]
    h = max(ah, bh, 1.0)
    overlap = min(abox[3], bbox[3]) - max(abox[1], bbox[1])
    gap = bbox[0] - abox[2]
    # OCR kutuları kenarlardan biraz geniş çıkar (özellikle 4K): yan yana kelimeler üst üste
    # binebilir; b'nin a'nın ortasından sonra başlaması yeterli
    same_row = (overlap >= 0.5 * min(ah, bh) and -0.8 * h <= gap <= 1.6 * h
                and bbox[0] > (abox[0] + abox[2]) / 2)
    if same_row:
        return True
    vgap = bbox[1] - abox[3]
    a_mid, b_mid = (abox[1] + abox[3]) / 2, (bbox[1] + bbox[3]) / 2
    return (a_long and b_mid - a_mid >= 0.6 * h and -0.5 * h <= vgap <= 0.9 * h and
            (abs(bbox[0] - abox[0]) <= 1.5 * h or
             (bbox[0] >= abox[0] - 0.3 * h and bbox[2] <= abox[2] + 2.0 * h)))


def is_long_text(text: str) -> bool:
    # alt satıra kayma yalnızca uzun isimlerde olur; kısa parça ('SJ1', 'GPU' gibi ikon
    # etiketleri) alttaki yazıyla birleştirilmez
    from .matcher import elen
    return elen(text) >= 12 or len(text.split()) >= 3


def merge_lines(lines: list) -> list:
    """Aynı satırda yan yana ya da alt alta (kaydırılmış) duran yazı parçalarının birleşimlerini üretir."""
    out = []
    for a in lines:
        a_long = is_long_text(a.text)
        for b in lines:
            if a is not b and joinable(a.box, b.box, a_long):
                out.append(OcrLine(f"{a.text} {b.text}", min(a.conf, b.conf), _union(a.box, b.box)))
    return out


class Scanner:
    def __init__(self, width_px: int = 720, height_px: int = 200, threads: int = 0,
                 ocr_kind: str = "multi", models_dir: Optional[Path] = None):
        self.width_px = width_px
        self.height_px = height_px
        self.threads = threads
        self.ocr_kind = ocr_kind            # 'multi' | 'cyrillic' | 'korean' (oyun diline göre)
        self.models_dir = models_dir or Path.home() / ".tarkovfiyat_models"
        self.engine_kind: Optional[str] = None
        self.tips = TipGeometry()
        self.strip_hits = 0
        self.strip_tries = 0
        self.engine = None
        self.upscale_small = 1.0       # 1080p ve altı için OCR öncesi büyütme
        self._sct = None
        self._sct_time = 0.0

    # ------------------------------------------------------------------ OCR motoru
    def init_engine(self, progress: Optional[Callable[[int], None]] = None) -> None:
        """OCR motorunu kurar. Rusça/Korece oyun için gerekirse ek modeli indirir (progress: bayt)."""
        from rapidocr import RapidOCR

        # küçük görüntülerde az sayıda iş parçacığı daha hızlı (çok çekirdek = bekleme yükü)
        threads = self.threads if self.threads > 0 else min(6, max(2, (os.cpu_count() or 4) // 2))
        params = {
            "Global.log_level": "error",
            "Global.use_cls": False,
            "EngineConfig.onnxruntime.intra_op_num_threads": int(threads),
            # kısa etiketler uzun balon yazısının genişliğine doldurulmasın (toplu okuma israfı)
            "Rec.rec_batch_num": 1,
            # küçük görüntüyü büyütmeden işle (çok daha hızlı)
            "Det.limit_type": "max",
            "Det.limit_side_len": 1600,
        }
        kind = self.ocr_kind

        self.engine = RapidOCR(params=params)
        self.engine_kind = kind
        # ısınma: gerçek taramaya benzer bir görüntüyle (ilk tarama yavaş olmasın)
        import cv2
        warm = np.full((200, 720, 3), 18, np.uint8)
        cv2.putText(warm, "Graphics card", (260, 120), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (210, 210, 200), 1)
        cv2.putText(warm, "GPU", (600, 40), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (210, 210, 200), 1)
        for _ in range(2):
            self.ocr(warm, (0, 0), 1.0, cursor=(250, 100))

    def ocr(self, img: np.ndarray, offset=(0, 0), upscale: float = 1.0, cursor: Optional[tuple] = None,
            det_scale: float = 1.0) -> list:
        """Görüntüdeki (imlece en yakın) yazıları okur."""
        src = img
        if upscale and abs(upscale - 1.0) > 1e-3:
            import cv2
            src = cv2.resize(img, None, fx=upscale, fy=upscale, interpolation=cv2.INTER_CUBIC)
        try:
            dets = self._detect(src, offset, upscale or 1.0, cursor, det_scale)
            return self._recognize(src, dets)
        except Exception:
            log.debug("iki aşamalı OCR olmadı, tam OCR kullanılıyor", exc_info=True)
            return self._ocr_full(src, offset, upscale or 1.0)

    def _rects(self, boxes, offset, upscale) -> list:
        ox, oy = offset
        rects = []
        for b in boxes:
            pts = np.asarray(b, dtype=float) / upscale
            rects.append((pts[:, 0].min() + ox, pts[:, 1].min() + oy, pts[:, 0].max() + ox, pts[:, 1].max() + oy))
        return rects

    def _detect(self, src, offset, upscale, cursor, det_scale: float = 1.0) -> list:
        """Yazı kutularını bulur, imlece yakınlığa göre sıralar: [(kutu, ekran dikdörtgeni), ...].
        det_scale < 1: kutular küçültülmüş görüntüde aranır (2K/4K'da çok daha hızlı), okuma yine
        tam çözünürlükten yapılır."""
        det_img = src
        if det_scale < 0.99:
            import cv2
            det_img = cv2.resize(src, None, fx=det_scale, fy=det_scale, interpolation=cv2.INTER_AREA)
        out = self.engine._load_det_model()(det_img)
        boxes = getattr(out, "boxes", None)
        if boxes is None or len(boxes) == 0:
            return []
        if det_scale < 0.99:
            boxes = [np.asarray(b, dtype=np.float32) / np.float32(det_scale) for b in boxes]
        else:
            boxes = [np.asarray(b, dtype=np.float32) for b in boxes]
        rects = self._rects(boxes, offset, upscale)
        idx = list(range(len(boxes)))
        if cursor is not None:
            px, py = cursor
            idx.sort(key=lambda i: rect_distance(px, py, rects[i]))
        return [(boxes[i], rects[i]) for i in idx[:MAX_BOXES if cursor is not None else 40]]

    def _recognize(self, src, dets: list) -> list:
        if not dets:
            return []
        crops = self.engine.crop_text_regions(src, [b for b, _ in dets])
        rec = self.engine.recognize_txt(crops)
        txts = list(rec.txts or ())
        scores = list(rec.scores or ())
        lines = []
        for j, (_, rect) in enumerate(dets):
            t = str(txts[j]).strip() if j < len(txts) and txts[j] else ""
            sc = float(scores[j]) if j < len(scores) else 0.0
            if t and sc >= 0.5:
                lines.append(OcrLine(t, sc, rect))
        return lines

    def _ocr_full(self, src, offset, upscale) -> list:
        out = self.engine(src, use_cls=False)
        boxes = getattr(out, "boxes", None)
        txts = getattr(out, "txts", None) or ()
        scores = getattr(out, "scores", None) or ()
        if boxes is None:
            return []
        rects = self._rects(boxes, offset, upscale)
        return [OcrLine(str(t).strip(), float(s), r) for r, t, s in zip(rects, txts, scores)
                if t and str(t).strip()]

    # ------------------------------------------------------------------ ekran
    def crop_rect(self, x: int, y: int, mon: tuple) -> tuple:
        mleft, mtop, mw, mh = mon
        scale = max(0.5, mh / 1080.0)
        w = min(int(self.width_px * scale), mw)
        h = min(int(self.height_px * scale), mh)
        left = int(x - w * 0.4)
        top = int(y - h / 2)
        return self._clamp(left, top, w, h, mon) + (scale,)

    @staticmethod
    def _clamp(left, top, w, h, mon) -> tuple:
        mleft, mtop, mw, mh = mon
        w, h = min(w, mw), min(h, mh)
        left = max(mleft, min(left, mleft + mw - w))
        top = max(mtop, min(top, mtop + mh - h))
        return int(left), int(top), int(w), int(h)

    def _screen(self):
        """Ekran yakalayıcıyı yeniden kullan (her taramada baştan kurmak yavaş); 30 sn'de bir tazele."""
        now = time.monotonic()
        if self._sct is None or now - self._sct_time > 30:
            if self._sct is not None:
                try:
                    self._sct.close()
                except Exception:
                    pass
            self._sct = open_mss()
            self._sct_time = now
        return self._sct

    def monitor_for(self, x: int, y: int) -> tuple:
        mons = self._screen().monitors
        mons = mons[1:] or mons
        m = next((m for m in mons if m["left"] <= x < m["left"] + m["width"]
                  and m["top"] <= y < m["top"] + m["height"]), mons[0])
        return (m["left"], m["top"], m["width"], m["height"])

    def grab_rect(self, left: int, top: int, w: int, h: int) -> np.ndarray:
        try:
            shot = self._screen().grab({"left": left, "top": top, "width": w, "height": h})
        except Exception:
            self._sct = None                   # bozulduysa yeniden kur ve bir kez daha dene
            shot = self._screen().grab({"left": left, "top": top, "width": w, "height": h})
        return np.ascontiguousarray(np.asarray(shot)[:, :, :3])   # BGRA -> BGR

    # ------------------------------------------------------------------ eşleştirme
    @staticmethod
    def identify(lines: list, cursor: tuple, matcher, scale: float) -> tuple:
        """(en iyi tam-isim adayı, en iyi kısa-isim adayı) döndürür."""
        px, py = cursor
        ranked = sorted(lines, key=lambda ln: rect_distance(px, py, ln.box))
        merged = merge_lines(ranked[:MAX_BOXES])
        best_name = best_short = None
        names: list = []
        for idx, (ln, is_merged) in enumerate([(ln, False) for ln in ranked] + [(ln, True) for ln in merged]):
            d = rect_distance(px, py, ln.box) / max(scale, 0.5)
            m = matcher.match_line(ln.text, deep=idx < 4 and not is_merged)
            if not m:
                continue
            if len(m.variants) > MAX_VARIANTS:
                # 'AK-74 5.45x3' gibi çok kısa/kesik okuma 8 farklı itemle başlıyor: liste göstermek yerine
                # okunamadı say (otomatik mod bir sonraki tam okumayı bekler)
                continue
            if m.kind == "name" and m.score < (MATCH_MIN_MERGED if is_merged else MATCH_MIN):
                continue
            s = (m.score + (8.0 if m.kind == "name" else 0.0) - min(d / 8.0, 40.0)
                 + (min(ln.conf, 1.0) - 0.9) * 20.0 - (6.0 if m.ambiguous else 0.0)
                 + min(len(m.key), 60) * 0.05)      # eşitlikte daha uzun (daha çok yazıyı açıklayan) isim
            cand = _Best(s, m, ln, d, merged=is_merged)
            # 'Bolts', 'Scav Vest' gibi kısa isimle aynı olan tam isimler imlecin dibinde değilse
            # başka bir itemin ikon etiketidir: balondaki asıl ismin önüne geçmesin
            far_label = m.kind == "name" and m.key in matcher.short and d > 30
            if m.kind == "name" and not far_label:
                names.append(cand)
                if best_name is None or s > best_name.score:
                    best_name = cand
            elif best_short is None or s > best_short.score:
                best_short = cand
        if best_name is not None and not best_name.merged and best_name.match.key:
            # 'ZSh-1-2M kask' tek başına bir itemin tam adı, ama yanındaki/altındaki '(siyah)' ile birlikte
            # okunan isim onun devamı: daha çok yazıyı açıklayan (birleşik) isim doğrudur
            k = best_name.match.key + " "
            ext = [c for c in names if c.merged and c.match.score >= 97 and not c.match.variants
                   and c.match.key.startswith(k) and c.line.text.startswith(best_name.line.text)]
            if ext:
                best_name = max(ext, key=lambda c: c.score)
        return best_name, best_short

    @staticmethod
    def _plausible_label(cand: _Best, cursor: tuple, scale: float) -> bool:
        """Kısa isim etiketi imlecin üzerindeki iteme ait olabilir mi? (etiket itemin sağ-üst köşesinde)."""
        if cand is None or cand.match.ambiguous or cand.match.score < 88:
            return False
        px, py = cursor
        x0, y0, x1, y1 = cand.line.box
        cell = CELL_1080 * scale
        return (x1 >= px - 4 * scale and y0 <= py + 4 * scale
                and x1 - px <= 4.2 * cell and py - y0 <= 2.6 * cell)

    def _analyze(self, img, rect, scale, cursor, matcher, first: int = FIRST_BOXES, exhaustive: bool = True,
                 more: int = 0):
        upscale = self.upscale_small if scale < 1.15 else 1.0
        det_scale = min(1.0, DET_SCALE_TARGET / scale) if scale > 1.2 else 1.0
        offset = (rect[0], rect[1])
        src = img
        if abs(upscale - 1.0) > 1e-3:
            import cv2
            src = cv2.resize(img, None, fx=upscale, fy=upscale, interpolation=cv2.INTER_CUBIC)
        try:
            dets = self._detect(src, offset, upscale, cursor, det_scale)
            # önce imlece en yakın birkaç yazı: isim balonu neredeyse hep bunların içinde
            lines = self._recognize(src, dets[:first])
            best_name, best_short = self.identify(lines, cursor, matcher, scale)
            rest = dets[first:]
            if rest and more > 0 and not self._good(best_name, matcher):
                # en yakın yazı balon değilmiş (hücre etiketi gibi): sıradaki birkaç yakın yazıya da bak
                lines = lines + self._recognize(src, rest[:more])
                best_name, best_short = self.identify(lines, cursor, matcher, scale)
                rest = rest[more:]
            if rest and self._good(best_name, matcher):
                # bulunan ismin yanında/altında okunmamış bir parça varsa (bölünmüş/kaymış isim) onu da oku:
                # 'ZSh-1-2M kask' + '(siyah)' gibi, ilk parça tek başına başka bir itemin tam adı olabilir
                ab = best_name.line.box
                a_long = is_long_text(best_name.line.text)
                cont = [d for d in rest if joinable(ab, d[1], a_long) or joinable(d[1], ab, True)]
                if cont:
                    lines = lines + self._recognize(src, cont)
                    best_name, best_short = self.identify(lines, cursor, matcher, scale)
                    rest = [d for d in rest if not any(d is c for c in cont)]
            if rest and exhaustive and not self._good(best_name, matcher):
                lines = lines + self._recognize(src, rest)
                best_name, best_short = self.identify(lines, cursor, matcher, scale)
        except Exception:
            log.debug("iki aşamalı OCR olmadı, tam OCR kullanılıyor", exc_info=True)
            lines = self._ocr_full(src, offset, upscale)
            best_name, best_short = self.identify(lines, cursor, matcher, scale)
        return lines, best_name, best_short

    @staticmethod
    def _touches_side(line: OcrLine, rect: tuple, scale: float, tol: Optional[float] = None) -> tuple[bool, bool]:
        left, top, w, h = rect
        tol = 8 * scale if tol is None else tol
        return line.box[0] <= left + tol, line.box[2] >= left + w - tol

    @staticmethod
    def _short_like(cand: Optional[_Best], matcher) -> bool:
        """Tam ismi aynı zamanda bir kısa isim olan itemler (ör. 'Bolts'): ikon etiketiyle karışabilir."""
        return cand is not None and cand.match.key in matcher.short

    def _good(self, cand: Optional[_Best], matcher) -> bool:
        return (cand is not None and cand.score >= NAME_GOOD and cand.match.score >= MATCH_GOOD
                and not cand.match.variants and not self._short_like(cand, matcher))

    def _rank(self, cand: Optional[_Best], matcher) -> tuple:
        if cand is None:
            return (-1, -1, -1e9)
        return (0 if cand.match.variants else 1, 0 if self._short_like(cand, matcher) else 1, cand.score)

    def _strip_read(self, img, rect: tuple, scale: float, cursor: tuple, matcher, exhaustive: bool = True):
        """Öğrenilmiş dar şeritte okuma. (satırlar, isim, kısa, şerit) ya da şerit yoksa None."""
        srect = self.tips.strip(cursor, rect, scale)
        if srect is None:
            return None
        ox, oy = srect[0] - rect[0], srect[1] - rect[1]
        sub = np.ascontiguousarray(img[oy:oy + srect[3], ox:ox + srect[2]])
        self.strip_tries += 1
        # şeritte imlece en yakın yazı neredeyse her zaman balonun kendisi: önce sadece onu oku
        lines, bn, bs = self._analyze(sub, srect, scale, cursor, matcher, first=1, exhaustive=exhaustive, more=1)
        return lines, bn, bs, srect

    def _tooltip(self, img, rect, scale, cursor, matcher):
        """Isolate the game's black, bordered nameplate before ranking inventory labels."""
        import cv2
        mask = cv2.inRange(img, (0, 0, 0), (13, 13, 13))
        candidates = []
        for contour in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
            x, y, w, h = cv2.boundingRect(contour)
            if not (max(17, 17 * scale) <= h <= max(50, 64 * scale) and w > 1.15 * h):
                continue
            # A clipped name may belong to another variant. Expand the crop in _read instead.
            if not x or x+w >= rect[2] or not y or y+h >= rect[3]:
                continue
            l, t = x + rect[0], y + rect[1]
            box = (l-1, t-1, l+w+1, t+h+1)
            distance = rect_distance(*cursor, box)
            if distance > max(45, 68 * scale) or cv2.contourArea(contour) < .92*(w-1)*(h-1):
                continue
            if min(mask[y-1,x:x+w].mean(), mask[y+h,x:x+w].mean()) > 40:
                continue
            if mask[y:y+h,x:x+w].mean() < 175:
                continue
            candidates.append((distance, box, x, y, w, h))
        if not candidates:
            return None
        _, box, x, y, w, h = min(candidates)
        crop = np.ascontiguousarray(img[y:y+h, x:x+w])
        lines = self.ocr(crop, (box[0]+1, box[1]+1), max(1., 78/h), cursor)
        # The border itself establishes proximity even when the text is inset.
        near = tuple(max(box[j], min(cursor[j], box[j+2])) for j in range(2))
        name, short = self.identify(lines, near, matcher, max(scale, h/37))
        return _Read(img, lines, name, short, 1, label_box=box)

    def _read(self, grab: Callable, rect: tuple, mon: tuple, scale: float, cursor: tuple, matcher,
              first_img=None, strip_only: bool = False, exhaustive: bool = True, skip_strip: bool = False) -> _Read:
        """Bir kez okur. Önce öğrenilmiş dar şerit; olmazsa tüm alan. En iyi isim kırpma alanının
        kenarında kesilmişse alanı genişletip tekrar okur. skip_strip: şerit bu görüntüde zaten denendi."""
        img = first_img if first_img is not None else grab(*rect)
        plate = self._tooltip(img, rect, scale, cursor, matcher)
        if plate and plate.name and not plate.name.match.variants and not plate.name.match.ambiguous and plate.name.score >= 88:
            return plate
        if plate and strip_only:
            return plate
        sr = None if skip_strip else self._strip_read(img, rect, scale, cursor, matcher, exhaustive=exhaustive)
        srect = None
        if sr is not None:
            lines, bn, bs, srect = sr
            if self._good(bn, matcher) and not any(self._touches_side(bn.line, srect, scale)):
                self.strip_hits += 1
                return _Read(img, lines, bn, bs, 1, srect, True)
            if strip_only:
                return _Read(img, lines, bn, bs, 1, srect, False)
        elif strip_only:
            return _Read(img, [], None, None, 0)
        lines, bn, bs = self._analyze(img, rect, scale, cursor, matcher, exhaustive=exhaustive)
        passes = 1 + int(sr is not None)
        cut_l = cut_r = False
        if bn is not None:
            cut_l, cut_r = self._touches_side(bn.line, rect, scale)
        if not (cut_l or cut_r) and not self._good(bn, matcher):
            # isim hiç eşleşmediyse kesik balon olabilir: imleç hizasında alanın kenarına değen uzun yazı
            # (ekranın sağında balon imlecin soluna döner, uzun isim alanın sol kenarında kesilir)
            # Balon imlece bitişiktir: sola dönmüşse sağ ucu, sağdaysa sol ucu imlecin hemen yanındadır
            # (ikon etiketleri böyle durmaz). Kenarda yarım kalan kelimeyi dedektör çoğu zaman kutuya
            # almaz: kenar toleransı geniş.
            near = 2.5 * CELL_1080 * scale
            tol = max(8 * scale, 0.09 * rect[2])
            px = cursor[0]
            for ln in lines:
                if not is_long_text(ln.text) or abs((ln.box[1] + ln.box[3]) / 2 - cursor[1]) > near:
                    continue
                lft, rgt = self._touches_side(ln, rect, scale, tol)
                cut_l = cut_l or (lft and px - 70 * scale <= ln.box[2] <= px + 10 * scale)
                cut_r = cut_r or (rgt and px - 10 * scale <= ln.box[0] <= px + 70 * scale)
        if cut_l or cut_r:
            left, top, w, h = rect
            extra = int(w * 0.6)
            rect2 = self._clamp(left - extra if cut_l else left, top,
                                w + extra * (int(cut_l) + int(cut_r)), h, mon)
            if rect2 != rect:
                img2 = grab(*rect2)
                lines2, bn2, bs2 = self._analyze(img2, rect2, scale, cursor, matcher, exhaustive=exhaustive)
                passes += 1
                if bn2 is not None:
                    img, lines, bn, bs, rect = img2, lines2, bn2, bs2, rect2
        if bn is not None:
            cut_l, cut_r = self._touches_side(bn.line, rect, scale)
            bn.cut = cut_l or cut_r
        return _Read(img, lines, bn, bs, passes, srect, False)

    @staticmethod
    def _wait_change(grab: Callable, rect: tuple, ref: np.ndarray, deadline: Optional[float], poll: float):
        """İsim balonu çıkana (ekran değişene) kadar bekle; değişince yeni görüntüyü döndür.
        deadline=None ise tek bir kez bakar."""
        while True:
            if poll:
                time.sleep(poll)
            cur = grab(*rect)
            if cur.shape != ref.shape:
                return cur
            diff = np.abs(cur.astype(np.int16) - ref.astype(np.int16)).max(axis=2)
            if int((diff > 30).sum()) >= max(60, int(0.0004 * diff.size)):
                if poll:
                    time.sleep(poll)           # balon tam çizilsin
                    cur = grab(*rect)
                return cur
            if deadline is None or time.perf_counter() >= deadline:
                return None

    def _scan(self, grab: Callable, x: int, y: int, mon: tuple, matcher,
              retry_grab: Optional[Callable] = None, wait: float = 0.0, poll: float = 0.06,
              max_retries: int = 2, allow_guess: bool = False) -> ScanResult:
        left, top, w, h, scale = self.crop_rect(x, y, mon)
        rect = (left, top, w, h)
        res = ScanResult(ok=False, cursor=(x, y), monitor=mon, scale=scale)
        if matcher is None:
            res.error = "err_no_data"
            return res
        base = grab(*rect)
        rd = self._read(grab, rect, mon, scale, (x, y), matcher, first_img=base)
        res.passes = rd.passes

        # İsim balonu henüz çıkmamış olabilir (oyun balonu gecikmeli gösterir): ekran değişince tekrar oku
        deadline = time.perf_counter() + wait
        tries = 0
        while (retry_grab is not None and tries < max_retries and not self._good(rd.name, matcher)
               and (wait <= 0 or time.perf_counter() < deadline)):
            dl = deadline
            if rd.name is not None and rd.name.score >= ACCEPT_SCORE and rd.name.dist <= 60:
                # imlecin dibindeki balon zaten okundu (ama rengi/sonu belirsiz): uzun beklemeye gerek yok
                dl = min(deadline, time.perf_counter() + SHORT_WAIT)
            new = self._wait_change(retry_grab, rect, base, dl if wait > 0 else None, poll)
            if new is None:
                break
            tries += 1
            base = new
            rd2 = self._read(retry_grab, rect, mon, scale, (x, y), matcher, first_img=new)
            res.passes += rd2.passes
            if self._rank(rd2.name, matcher) > self._rank(rd.name, matcher):
                rd2.short = rd2.short or rd.short
                rd = rd2
        return self._finish(res, rd, matcher, allow_guess)

    def _finish(self, res: ScanResult, rd: _Read, matcher, allow_guess: bool) -> ScanResult:
        """Okunanlardan sonucu seç; iyi bir balon okumasıysa balonun yerini öğren."""
        x, y = res.cursor
        best_name, best_short = rd.name, rd.short
        res.lines = rd.lines
        res._img = rd.img          # debug kaydı için
        chosen, guess = None, False
        if best_name is not None and best_name.score >= ACCEPT_SCORE:
            # 'Bolts' gibi kısa-isim-gibi tam isimler sadece imlecin dibindeyse (balon) kabul edilir;
            # ekran kenarında kesik okunmuş isimler ancak neredeyse birebir eşleşirse kabul edilir
            near_ok = not self._short_like(best_name, matcher) or best_name.dist <= 30
            cut_ok = not best_name.cut or best_name.match.score >= 96 or best_name.match.variants
            if near_ok and cut_ok:
                chosen = best_name
        if chosen is None and allow_guess and self._plausible_label(best_short, (x, y), res.scale) \
                and best_short.score >= ACCEPT_SCORE:
            chosen, guess = best_short, True
        if chosen is not None:
            m = chosen.match
            res.ok, res.item_id, res.lang, res.kind = True, m.item_id, m.lang, m.kind
            res.score, res.ambiguous, res.guess, res.matched_text = chosen.score, m.ambiguous, guess, chosen.line.text
            res.variants = list(m.variants)
            if rd.label_box:
                res.label_box = rd.label_box
            else:
                l, t, r, b = chosen.line.box
                pad = round(12 * res.scale)
                res.label_box = (l-pad, t-pad, r+pad, b+pad)
            if (not guess and not m.variants and self._good(chosen, matcher) and chosen.dist <= 60
                    and m.score >= 95 and not chosen.cut):
                missed = rd.strip if (rd.strip is not None and not rd.strip_hit) else None
                self.tips.learn(chosen.line.box, (x, y), res.scale, missed_strip=missed)
        elif not rd.lines:
            res.error = "err_no_text"
        else:
            res.error = "err_no_tooltip"
        return res

    # ------------------------------------------------------------------ otomatik mod için
    def grab_frame(self, x: int, y: int) -> tuple:
        """İmlecin çevresinin görüntüsü: (görüntü, alan, monitör, ölçek)."""
        mon = self.monitor_for(x, y)
        left, top, w, h, scale = self.crop_rect(x, y, mon)
        rect = (left, top, w, h)
        return self.grab_rect(*rect), rect, mon, scale

    def scan_frame(self, img: np.ndarray, rect: tuple, mon: tuple, scale: float, x: int, y: int, matcher,
                   strip_only: bool = False, allow_guess: bool = False,
                   grab: Optional[Callable] = None, exhaustive: bool = False, skip_strip: bool = False) -> ScanResult:
        """Önceden alınmış görüntüde beklemesiz tek okuma (otomatik mod). strip_only: sadece öğrenilmiş
        dar şerit. exhaustive=False: sadece imlece en yakın birkaç yazı okunur (balon yoksa ucuz biter)."""
        t0 = time.perf_counter()
        res = ScanResult(ok=False, cursor=(x, y), monitor=mon, scale=scale)
        if matcher is None:
            res.error = "err_no_data"
            return res
        rd = self._read(grab or self.grab_rect, rect, mon, scale, (x, y), matcher, first_img=img,
                        strip_only=strip_only, exhaustive=exhaustive, skip_strip=skip_strip)
        res.passes = rd.passes
        res = self._finish(res, rd, matcher, allow_guess)
        res.elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return res

    def scan_screen(self, x: int, y: int, matcher, debug_dir: Optional[Path] = None,
                    wait: float = 1.0, allow_guess: bool = False) -> ScanResult:
        t0 = time.perf_counter()
        try:
            mon = self.monitor_for(x, y)
            res = self._scan(self.grab_rect, x, y, mon, matcher, retry_grab=self.grab_rect,
                             wait=wait, poll=0.06, allow_guess=allow_guess)
        except Exception:
            log.exception("tarama hatası")
            self._sct = None
            return ScanResult(ok=False, cursor=(x, y), error="err_capture")
        res.elapsed_ms = int((time.perf_counter() - t0) * 1000)
        if debug_dir:
            self.save_debug(debug_dir, getattr(res, "_img", None), res, matcher)
        return res

    def scan_image(self, full_bgr: np.ndarray, x: int, y: int, matcher, mon: Optional[tuple] = None,
                   later_bgr: Optional[np.ndarray] = None, allow_guess: bool = False) -> ScanResult:
        """Test/sorun giderme: kayıtlı ekran görüntüsünde tarama. later_bgr: 'biraz sonraki' ekran."""
        t0 = time.perf_counter()
        h, w = full_bgr.shape[:2]
        mon = mon or (0, 0, w, h)

        def crop_from(src):
            def grab(left, top, cw, ch):
                return np.ascontiguousarray(src[top - mon[1]:top - mon[1] + ch, left - mon[0]:left - mon[0] + cw])
            return grab

        res = self._scan(crop_from(full_bgr), x, y, mon, matcher,
                         retry_grab=crop_from(later_bgr) if later_bgr is not None else None,
                         wait=0.0, poll=0.0, max_retries=1, allow_guess=allow_guess)
        res.elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return res

    @staticmethod
    def save_debug(debug_dir: Path, img, res: ScanResult, matcher) -> None:
        try:
            from PIL import Image
            debug_dir.mkdir(parents=True, exist_ok=True)
            stamp = time.strftime("%Y%m%d_%H%M%S")
            if img is not None:
                Image.fromarray(img[:, :, ::-1]).save(debug_dir / f"tarama_{stamp}.png")
            name = ""
            if res.ok and matcher is not None:
                it = matcher.items.get(res.item_id)
                name = it.name if it else res.item_id
                if res.variants:
                    name = "VARYANT: " + " | ".join(matcher.items[i].name for i, _ in res.variants
                                                    if i in matcher.items)
            lines = [f"imlec={res.cursor} monitor={res.monitor} olcek={res.scale:.2f} sure={res.elapsed_ms}ms "
                     f"gecis={res.passes}",
                     f"sonuc={'BULUNDU: ' + name if res.ok else 'YOK: ' + res.error} skor={res.score:.1f} "
                     f"tur={res.kind} tahmin={res.guess} belirsiz={res.ambiguous} okunan='{res.matched_text}'",
                     "--- OCR satirlari ---"]
            for ln in res.lines:
                lines.append(f"{ln.conf:.2f}  {tuple(int(v) for v in ln.box)}  {ln.text}")
            (debug_dir / f"tarama_{stamp}.txt").write_text("\n".join(lines), encoding="utf-8")
        except Exception:
            log.exception("debug kaydı yazılamadı")
