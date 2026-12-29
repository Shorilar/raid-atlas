"""Otomatik tarama: imleç bir itemin üstünde durup oyunun isim balonu çıkınca fiyat kartı kendiliğinden açılır.

Ekran sürekli (saniyede ~20 kez, küçük bir alan) izlenir ama ağır iş olan yazı okuma (OCR) sadece
gerektiğinde çalışır:
  * imleç durduğunda, öğrenilmiş balon şeridine bir kez hızlıca bakılır (balon hazırsa anında sonuç),
  * şeritte yoksa ve oyun balonu genelde hemen gösteriyorsa (bu, taramalardan öğrenilir) geniş alan hemen okunur;
    balonu geç gösteriyorsa ekranın değişmesi beklenir,
  * imlecin çevresi değişip oturduğunda (balon çıktı / stash kaydırıldı) okunur,
  * aynı görüntü iki kez okunmaz; sonuç çıkmayan yerde birkaç denemeden sonra okumalar seyrekleşir,
  * oyun önde değilken ya da imleç gizliyken (raid'de envanter kapalı) hiç okuma yapılmaz.
Bu sayede FPS'e etkisi en aza iner.
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Callable, Optional

import numpy as np

log = logging.getLogger(__name__)


def frame_changed(cur: np.ndarray, ref: np.ndarray) -> bool:
    """İki ekran parçası belirgin biçimde farklı mı? (isim balonu çıkması/kaybolması gibi)"""
    if cur is None or ref is None or cur.shape != ref.shape:
        return True
    a = cur[::2, ::2].astype(np.int16)          # yarı çözünürlük yeterli, 4 kat hızlı
    b = ref[::2, ::2].astype(np.int16)
    diff = np.abs(a - b).max(axis=2)
    return int((diff > 30).sum()) >= max(15, int(0.0004 * diff.size))


def _dist(a: tuple, b: tuple) -> float:
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


@dataclass
class _Stop:
    pos: tuple
    since: float                            # durak başladı (imleç durduktan 'dwell' sonra)
    ref: Optional[np.ndarray] = None        # en son okunan (ya da ilk bakılan) görüntü
    prev: Optional[np.ndarray] = None       # bir önceki kontroldeki görüntü (oturdu mu?)
    first: Optional[np.ndarray] = None      # ilk bakıştaki görüntü (balon o an açık mıydı?)
    strip_ref: Optional[np.ndarray] = None  # şeridin en son ıskaladığı görüntü (değişmediyse tekrar denenmez)
    reads: int = 0
    misses: int = 0
    last_read: float = 0.0
    full_done: bool = False
    want_full: bool = False                 # şerit ıskaladı, balon büyük ihtimalle açık: hemen geniş oku
    unstable: int = 0
    got: bool = False                       # bu durakta kart çıktı
    last_err: str = ""
    last_text: str = ""


class AutoWatcher:
    """OCR iş parçacığından düzenli çağrılır: step() bir sonraki çağrıya kadar beklenecek süreyi döndürür."""

    def __init__(self, scanner, *, get_cursor: Callable[[], tuple],
                 on_result: Callable, on_hide: Callable[[], None],
                 game_state: Callable[[tuple], str] = lambda pos: "oyun",
                 cursor_visible: Callable[[], bool] = lambda: True,
                 overlay_visible: Optional[Callable[[], bool]] = None,
                 mask_rect: Callable[[], Optional[tuple]] = lambda: None,
                 on_state: Callable[[str], None] = lambda s: None,
                 on_hint: Callable[[str], None] = lambda text: None,
                 clock: Callable[[], float] = time.monotonic):
        self.scanner = scanner
        self.get_cursor = get_cursor
        self.on_result = on_result
        self.on_hide = on_hide
        self.game_state = game_state
        self.cursor_visible = cursor_visible
        self.overlay_visible = overlay_visible
        self.mask_rect = mask_rect
        self.on_state = on_state
        self.on_hint = on_hint
        self.clock = clock
        # ayarlar (1080p ölçeğinde pikseller)
        self.enabled = True
        self.only_game = True
        self.allow_guess = False
        self.dwell = 0.10           # imleç bu kadar sabit kalınca "durdu" sayılır
        self.move_px = 5            # bu kadar oynama hareket sayılmaz
        self.hide_px = 30           # kart açıkken imleç bu kadar uzaklaşınca kart kapanır
        self.interval = 0.1         # iki okuma arasında en az bu kadar süre
        self.check_every = 0.03     # balon beklenirken ekran değişimi kontrol aralığı
        self.check_shown = 0.15     # kart açıkken (stash kaydırılırsa diye) kontrol aralığı
        self.full_after = 0.45      # durduktan sonra değişim olmasa da bir kez geniş alan okuması
        self.max_reads = 6          # bir durakta bu kadar okumadan sonra okumalar seyrekleşir ...
        self.backoff = 0.6          # ... (en az bu kadar arayla, sadece ekran değişince) ...
        self.max_reads_hard = 14    # ... ve en fazla bu kadar okuma (sonra imleç kıpırdayana kadar sus)
        self.early_rate = 0.6       # oyun balonu imleç durunca hemen mi çıkıyor? (taramalardan öğrenilir)
        self.stats = {"durak": 0, "kart": 0, "kartsiz": 0}
        self._last_miss_log = 0.0
        from collections import deque
        self._recent = deque(maxlen=12)     # son durakların sonucu: 'kart' / 'uzun' (tanınmayan uzun yazı) / 'boş'
        self._hint_at = -1e9
        # durum
        self.last_pos: Optional[tuple] = None
        self.moved_at = 0.0
        self.stop: Optional[_Stop] = None
        self.shown_key = None
        self.shown_pos: Optional[tuple] = None
        self.reads_total = 0
        self.state = ""
        self._scale_cache: dict = {}

    # ------------------------------------------------------------------ yardımcılar
    def _set_state(self, s: str) -> None:
        if s != self.state:
            self.state = s
            try:
                self.on_state(s)
            except Exception:
                log.debug("durum bildirilemedi", exc_info=True)

    def _hide(self) -> None:
        if self.shown_key is not None:
            self.shown_key = None
            self.shown_pos = None
            self.on_hide()

    def reset(self, hide: bool = False) -> None:
        self._end_stop()
        if hide:
            self._hide()

    def _early(self) -> bool:
        return self.early_rate >= 0.3

    def _end_stop(self) -> None:
        """Durak bitti (imleç kıpırdadı): okunup da kart çıkmadıysa sebebini kayda geçir (sorun giderme)."""
        st = self.stop
        self.stop = None
        if st is None or st.reads == 0:
            return
        self.stats["durak"] += 1
        if st.got:
            self.stats["kart"] += 1
            self._recent.append("kart")
            return
        self.stats["kartsiz"] += 1
        now = self.clock()
        long_text = len(st.last_text) >= 14 and len(st.last_text.split()) >= 2
        self._recent.append("uzun" if long_text else "boş")
        if (len(self._recent) >= 10 and "kart" not in self._recent and list(self._recent).count("uzun") >= 8
                and now - self._hint_at > 600):
            # imlecin dibinde uzun yazılar var ama hiçbiri item ismi olarak tanınmıyor: büyük ihtimalle
            # oyunun dili seçilenden farklı (ör. Windows İngilizce, oyun Türkçe)
            self._hint_at = now
            self._recent.clear()
            try:
                self.on_hint(st.last_text)
            except Exception:
                log.debug("ipucu bildirilemedi", exc_info=True)
        if now - self._last_miss_log >= 3.0:
            self._last_miss_log = now
            log.info("otomatik: kart çıkmadı (%d okuma, %.1f sn durdu, %s%s)", st.reads, now - st.since,
                     st.last_err or "eşleşme yok", f", en yakın yazı='{st.last_text}'" if st.last_text else "")

    def note_shown(self, res) -> None:
        """Elle tarama (F2) sonucu gösterildi: aynı item için otomatik kart tekrar açılmasın."""
        if res is not None and res.ok:
            self.shown_key = (res.item_id, tuple(res.variants))
            self.shown_pos = res.cursor
            if self.stop is not None:
                self.stop.got = True
        self._end_stop()
        self.last_pos = None

    def _scale(self, pos: tuple) -> float:
        try:
            mon = self.scanner.monitor_for(*pos)
            return max(0.5, mon[3] / 1080.0)
        except Exception:
            return 1.0

    def _grab(self, pos: tuple):
        """İmlecin çevresi + (kart ekran görüntüsünden hariç tutulamadıysa) kartın bu alandaki yeri."""
        img, rect, mon, scale = self.scanner.grab_frame(*pos)
        mask = None
        mr = self.mask_rect()
        if mr is not None:
            x0, y0, x1, y1 = mr
            l, t, w, h = rect
            a, b = max(0, int(x0) - l), max(0, int(y0) - t)
            c, d = min(w, int(x1) - l), min(h, int(y1) - t)
            if c > a and d > b:
                mask = (a, b, c, d)
        return img, rect, mon, scale, mask

    @staticmethod
    def _masked(img, mask):
        """Kendi kartımızın olduğu yeri boya (kartı okumayalım, kart açıldı diye 'ekran değişti' demeyelim)."""
        if img is None or mask is None:
            return img
        a, b, c, d = mask
        out = img.copy()
        out[b:d, a:c] = 0
        return out

    # ------------------------------------------------------------------ ana adım
    def step(self, matcher) -> float:
        now = self.clock()
        if not self.enabled:
            self._set_state("kapalı")
            self.reset(hide=True)
            self.last_pos = None
            return 0.25
        if matcher is None:
            self._set_state("hazırlanıyor")
            return 0.25
        pos = self.get_cursor()
        if self.only_game:
            gs = self.game_state(pos)
            if gs != "oyun":
                self._set_state("oyun bekleniyor" if gs == "kapalı" else "imleç oyunun dışında")
                self.reset(hide=True)
                self.last_pos = None
                return 0.25
        self._set_state("izleniyor")

        # kart kendi kendine kapandıysa (imleç uzaklaştı ve geri döndü gibi) yeniden okunabilsin
        if self.shown_key is not None and self.overlay_visible is not None and not self.overlay_visible():
            self.shown_key = self.shown_pos = None
            if self.stop is not None:
                self.stop.got = True            # kart bu durakta gösterilmişti
            self._end_stop()

        scale = self._scale(pos)
        if self.last_pos is None or _dist(pos, self.last_pos) > self.move_px * scale:
            if self.shown_pos is not None and _dist(pos, self.shown_pos) > self.hide_px * scale:
                self._hide()
            self._end_stop()
            self.last_pos, self.moved_at = pos, now
            return self.check_every
        if now - self.moved_at < self.dwell:
            return max(0.01, self.dwell - (now - self.moved_at))
        if not self.cursor_visible():
            self.reset(hide=True)
            return 0.1

        st = self.stop
        if st is None:
            st = self.stop = _Stop(pos=pos, since=now)
        if st.reads >= self.max_reads_hard:
            return 0.2                      # bu noktada yeterince bakıldı; imleç kıpırdayınca devam

        raw, rect, mon, sc, mask = self._grab(pos)
        img = self._masked(raw, mask)
        first_look = st.ref is None
        changed = first_look or frame_changed(img, self._masked(st.ref, mask))
        stable = st.prev is not None and not frame_changed(img, self._masked(st.prev, mask))
        st.prev = raw

        poll = self.check_shown if (self.shown_key is not None and st.misses == 0) else self.check_every
        mode = None
        if first_look:
            # ilk bakış: balonun öğrenilmiş yeri varsa önce sadece orayı oku (balon hazırsa anında sonuç);
            # yer bilinmiyorsa ve oyun balonu genelde hemen gösteriyorsa geniş alanı hemen oku,
            # göstermiyorsa ekranın değişmesini (balonun çıkmasını) bekle
            st.ref = st.first = raw
            if self.scanner.tips.strip(pos, rect, sc) is not None:
                mode = "strip"
            elif self._early():
                mode = "full"
        elif st.want_full:
            mode = "full"                   # şerit ıskaladı ama balon büyük ihtimalle açık (yeri farklı)
        elif changed:
            if stable or st.unstable >= 3:   # sürekli hareketli alan (ör. karakter modeli): fazla bekleme
                mode = "full"
            else:
                st.unstable += 1
        elif not st.full_done and now - st.since >= self.full_after:
            mode = "full"                   # balon baştan beri açıktı ama şeritte bulunamadı
        elif self.shown_key is not None and st.misses == 1:
            mode = "full"                   # etiket kaybolduğunda görüntü tekrar değişmeyebilir
        if mode is None:
            return poll
        soft = st.reads >= self.max_reads
        if soft and not changed and not st.misses == 1:
            return 0.15                     # çok okundu: artık sadece ekran değişince (seyrek) bak
        gap = self.backoff if soft else (0.0 if st.want_full else self.interval)
        wait = gap - (now - st.last_read)
        if st.reads and wait > 0:
            return min(wait, self.check_every)

        skip = (mode == "full" and st.strip_ref is not None
                and not frame_changed(img, self._masked(st.strip_ref, mask)))
        res = self.scanner.scan_frame(img, rect, mon, sc, pos[0], pos[1], matcher,
                                      strip_only=(mode == "strip"), allow_guess=self.allow_guess, skip_strip=skip)
        log.debug("otomatik okuma: %s %s -> %s %s (%d ms)", mode, pos,
                  "bulundu" if res.ok else "yok", res.matched_text if res.ok else res.error, res.elapsed_ms)
        st.reads += 1
        st.unstable = 0
        st.last_read = self.clock()
        st.ref = raw
        self.reads_total += 1
        if mode == "full":
            st.full_done = True
            st.want_full = False
        if res.confident:
            st.misses = 0
            st.full_done = True             # bulundu: zamanlı geniş okumaya gerek yok
            if not st.got:
                st.got = True
                # balon ilk bakışta zaten açık mıydı? (ekran o andan beri değişmediyse evet)
                early = st.first is not None and not frame_changed(img, self._masked(st.first, mask))
                self.early_rate = 0.8 * self.early_rate + 0.2 * (1.0 if early else 0.0)
            res.wait_ms = int((self.clock() - self.moved_at) * 1000)   # imleç durduktan kart çıkana kadar
            key = (res.item_id, tuple(res.variants))
            if key != self.shown_key or pos != self.shown_pos:
                self.on_result(res)
                if self.shown_key is not None:
                    st.reads = 0            # imleç kıpırdamadan başka item geldi (stash kaydırıldı): yeni hak
            self.shown_key, self.shown_pos = key, pos
        else:
            st.last_err = res.error
            if res.lines:
                near = min(res.lines, key=lambda ln: abs((ln.box[0] + ln.box[2]) / 2 - pos[0])
                           + abs((ln.box[1] + ln.box[3]) / 2 - pos[1]))
                st.last_text = near.text[:60]
            if mode == "strip":
                st.strip_ref = raw
                if self._early():
                    st.want_full = True     # balon büyük ihtimalle açık ama şeridin dışında: hemen geniş oku
            if mode == "full":
                st.misses += 1
                if self.shown_key is not None and st.misses >= 2:
                    self._hide()        # aynı yerde artık item okunmuyor (kaydırıldı / balon kayboldu)
        return self.check_shown if res.confident else self.check_every
