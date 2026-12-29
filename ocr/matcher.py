"""OCR ile okunan metni item isimleriyle bulanık (fuzzy) eşleştirir; arama kutusu için de kullanılır.

Renk/sürüm varyantlarına dikkat: 'Bastion helmet (Armor Black)' ile '(OD Green)' gibi isimler sadece
sondaki kelimelerle ayrılır. Okunan yazıda bu ayırt edici kelimeler yoksa (isim kesik ya da iki satıra
bölünmüş okunduysa) tahmin yapılmaz; olası varyantların hepsi döndürülür.
"""
from __future__ import annotations

import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from typing import Optional

from rapidfuzz import fuzz, process

_FOLD = str.maketrans({
    "ı": "i", "İ": "i", "ğ": "g", "Ğ": "g", "ş": "s", "Ş": "s", "ç": "c", "Ç": "c",
    "ö": "o", "Ö": "o", "ü": "u", "Ü": "u", "â": "a", "Â": "a", "î": "i", "û": "u",
})
# OCR'nin karıştırdığı benzer harfler: hem isimlere hem okunan metne uygulanır, ikisi aynı biçime iner.
# Kiril harflerin Latin'e benzeyenleri ('Magpul' -> 'МаgриI' okunabiliyor), çarpı işareti, ve
# Çince/Japonca aynı karakterin iki yazılışı (弹/弾 gibi).
_HOMO = str.maketrans({
    "а": "a", "в": "b", "е": "e", "ё": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c",
    "т": "t", "у": "y", "х": "x", "и": "u", "й": "u", "п": "n", "г": "r", "з": "3", "×": "x",
    "弹": "弾", "发": "発", "药": "薬", "机": "機", "战": "戦", "术": "術", "军": "軍", "门": "門", "车": "車",
    "电": "電", "线": "線", "关": "関", "气": "気", "压": "圧", "验": "験", "处": "処", "应": "応", "钢": "鋼",
    "铁": "鉄", "锁": "鎖", "图": "図", "带": "帯", "绷": "繃", "剂": "剤", "疗": "療", "实": "実", "读": "読",
    "书": "書", "记": "記", "设": "設", "备": "備", "罐": "缶", "黑": "黒", "绿": "緑", "红": "紅", "头": "頭",
    "镜": "鏡", "显": "顕", "烟": "煙", "饼": "餅", "鱼": "魚", "汤": "湯", "盐": "塩", "钥": "鑰", "枪": "槍",
    "险": "険", "单": "単", "称": "称", "区": "区", "转": "転", "换": "換", "热": "熱", "冷": "冷",
})
# Kiril modeliyle okunan oyunlarda I/l/1 de sık karışır (sadece o dilde açılır)
_STRONG = str.maketrans({"i": "l", "1": "l", "|": "l", "!": "l"})
_NON_WORD = re.compile(r"[\W_]+")

# Oyun menüsü yazıları (gerçek kullanım log'undan): flea market yolu 'Ammo > Rounds > .300 Blackout' ve
# kategori/ilan sayısı '... (6)'. Item isimlerinde '>' yok; sonda yalnız sayı olan parantez de yok
# ('(30 pcs)' gibi paket adları sayı+kelime).
_CRUMB = re.compile(r"\s[>›»]\s|\S[>›»]\S.*[>›»]")
_COUNT_SUFFIX = re.compile(r"\s*[\(\[]\s*\d{1,5}\s*[\)\]]\s*$")

MAX_VARIANTS = 4         # daha fazla varyant: okunan yazı çok kısa/kesik, liste göstermeye değmez
GROUP_DELTA = 8.0        # en iyi adaydan bu kadar puan yakın adaylar "kardeş" sayılır
NEAR_EXACT = 97.0        # bunun üstü ve rakiplerden belirgin önde ise doğrudan kabul


def elen(s: str) -> int:
    """Etkin uzunluk: Çince/Japonca/Korece karakterler bilgi bakımından iki Latin harf sayılır."""
    return len(s) + sum(1 for ch in s if ord(ch) >= 0x2E80)


def norm(text: Optional[str], strong: bool = False) -> str:
    """Küçük harf, aksanları ve benzer harfleri sadeleştir, noktalama at:
    'Grafik Kartı (x)' -> 'grafik karti x', 'Магазин' -> 'mara3uh' (OCR çıktısıyla aynı biçim)."""
    if not text:
        return ""
    s = text.translate(_FOLD).lower()
    s = unicodedata.normalize("NFKD", s)
    # sadece Latin/Kiril aksanları atılır; Japonca/Korece birleşik karakterler korunur
    s = "".join(ch for ch in s if not ("\u0300" <= ch <= "\u036f"))
    s = unicodedata.normalize("NFC", s)
    s = s.translate(_HOMO)
    if strong:
        s = s.translate(_STRONG)
    s = _NON_WORD.sub(" ", s)
    return " ".join(s.split())


@dataclass
class TextMatch:
    item_id: str
    kind: str          # "name" (tam isim) | "short" (kısa isim)
    lang: str          # eşleşen ismin dili ("en", "ru", "zh", ...)
    key: str           # eşleşen normalize isim
    score: float       # 0-100
    ambiguous: bool    # aynı isimli birden çok item var mı
    variants: tuple = ()   # varyant ayırt edilemediyse olası itemler [(id, dil), ...]


class Matcher:
    def __init__(self, items: dict, langs=("en",), strong: bool = False):
        """langs: hangi dillerdeki isimler aransın (İngilizce + oyun dili + arayüz dili).
        strong: Kiril modeliyle okunan oyunlar için I/l/1 karışıklığını da sadeleştir."""
        self.items = items
        # aynı biçime inen isimlerde (ör. '5.56x45мм M855' / '5.56x45mm M855') oyun dili öne geçsin: kartta
        # oyunda görünen isim yazsın. İngilizce her zaman en sonda ve her zaman aranır.
        self.langs = tuple(dict.fromkeys([x for x in langs if x != "en"] + ["en"]))
        self.strong = strong
        full: dict[str, list] = {}
        short: dict[str, list] = {}
        for it in items.values():
            for lang in self.langs:
                if lang == "en":
                    nm, sn = it.name, it.short
                else:
                    v = it.names.get(lang)
                    if not v:
                        continue
                    nm, sn = v
                k = norm(nm, strong)
                if len(k) >= 2 and (it.id, lang) not in full.get(k, ()):
                    full.setdefault(k, []).append((it.id, lang))
                k = norm(sn, strong)
                if len(k) >= 2 and (it.id, lang) not in short.get(k, ()):
                    short.setdefault(k, []).append((it.id, lang))
        self.full = full
        # isimlerde geçen karakterler: başka yazıdan OCR gürültüsü (İngilizce oyunda '口' gibi) eşleşmeyi bozmasın
        chars = {" "}
        for k in list(full) + list(short):
            chars.update(k)
        self._chars = frozenset(chars)
        self.full_keys = list(full.keys())
        self._key_tokens = [(k, k.split()) for k in self.full_keys]
        # boşluksuz hâller: OCR boşlukları sık yanlış okur ('T H I C C' -> 'THICC', '5.45x39' -> '5 45 x39')
        nospace: dict[str, list] = {}
        for k in self.full_keys:
            nospace.setdefault(k.replace(" ", ""), []).append(k)
        self._nospace = nospace
        self._nospace_keys = list(nospace.keys())
        self.short = short
        self.short_keys = list(short.keys())

    # ------------------------------------------------------------------ yardımcılar
    def _q(self, text: Optional[str]) -> str:
        q = norm(text, self.strong)
        if all(ch in self._chars for ch in q):
            return q
        return " ".join("".join(ch if ch in self._chars else " " for ch in q).split())

    def _pick(self, entries: list) -> tuple[str, str, bool]:
        """Aynı anahtara sahip itemlerden en mantıklısını seç (fiyatı olan, en pahalı)."""
        ids = []
        for iid, lang in entries:
            if iid not in [i for i, _ in ids]:
                ids.append((iid, lang))
        if len(ids) == 1:
            return ids[0][0], ids[0][1], False

        def rank(e):
            it = self.items.get(e[0])
            if not it:
                return (0, 0)
            return (1 if it.has_price else 0, it.last_low or it.avg24 or it.base_price or 0)

        best = max(ids, key=rank)
        names = {self.items[i].name for i, _ in ids if i in self.items}
        return best[0], best[1], len(names) > 1

    def _full_candidates(self, q: str, cutoff: float, limit: int = 6) -> list[tuple[str, float]]:
        res = process.extract(q, self.full_keys, scorer=fuzz.ratio, score_cutoff=cutoff, limit=limit)
        return [(k, float(s)) for k, s, _ in res]

    @staticmethod
    def _coverage(q: str, keys: list[str]) -> list[Optional[tuple[float, int]]]:
        """Her adayın diğerlerinden AYIRAN kelimelerinin okunan metinde ne kadarı var: (oran 0-1, adet).
        Ayıran kelimesi olmayan aday (diğerlerinin kısa hali) için None."""
        counters = [Counter(k.split()) for k in keys]
        common = counters[0].copy()
        for c in counters[1:]:
            common &= c
        vocab = set()
        for c in counters:
            vocab.update(c)
        seen = Counter()
        for tok in q.split():
            best = process.extractOne(tok, vocab, scorer=fuzz.ratio, score_cutoff=75) if vocab else None
            if best:
                seen[best[0]] += 1
        out: list[Optional[tuple[float, int]]] = []
        for c in counters:
            distinct = c - common
            total = sum(distinct.values())
            if not total:
                out.append(None)
                continue
            covered = sum(min(cnt, max(0, seen[tok] - common[tok])) for tok, cnt in distinct.items())
            out.append((covered / total, covered))
        return out

    def _resolve(self, q: str, cands: list[tuple[str, float]]) -> Optional[tuple[str, float, tuple]]:
        """Adaylar arasından seç. (anahtar, skor, varyantlar) döndürür; varyantlar boş değilse belirsiz."""
        if not cands:
            return None
        top_key, top_score = cands[0]
        second = cands[1][1] if len(cands) > 1 else 0.0
        if top_score >= 99.5 or (top_score >= NEAR_EXACT and second <= top_score - 4):
            return top_key, top_score, ()
        group = [(k, s) for k, s in cands if top_score - s <= GROUP_DELTA]
        if len(group) == 1:
            return top_key, top_score, ()
        keys = [k for k, _ in group]
        covs = self._coverage(q, keys)
        ranked = sorted(((c[0], c[1], group[i][1], i) for i, c in enumerate(covs) if c is not None),
                        reverse=True)
        if ranked:
            b_cov, b_n, _, b_i = ranked[0]
            n_cov, n_n = (ranked[1][0], ranked[1][1]) if len(ranked) > 1 else (0.0, 0)
            decisive = b_cov - n_cov >= 0.34 or (b_cov >= 0.999 and (n_cov < 0.999 or b_n > n_n))
            if b_cov >= 0.5 and decisive:
                return keys[b_i], max(group[b_i][1], top_score - 2.0), ()
        # okunan metinle başlayan tüm isimler (kesik isim) varsa varyant listesi onlardan oluşsun
        pre = self._prefix_keys(q)
        if 2 <= len(pre) <= 12:
            keys = pre
        # okunan her kelimeyi içermeyen isim varyant değildir: '9x19 30-round magazine' okununca
        # 20 mermilikler, 'AK-74 polymer pistol' okununca dipçikler listeye girmesin (gerçek log)
        comp = [k for k in keys if self._token_compatible(q, k)]
        if len(comp) == 1:
            score = dict(cands).get(comp[0], top_score - 2.0)
            return comp[0], max(score, top_score - 3.0), ()
        if comp:
            keys = comp
        if top_key not in keys:
            top_key = keys[0]
        return top_key, top_score, self._variants(keys)

    @staticmethod
    def _token_compatible(q: str, key: str) -> bool:
        """Okunan her kelime ismin bir kelimesine uyuyor mu? Son kelime kesik olabilir ('stoc' -> 'stock'),
        ilk kelimenin başı kesik olabilir ('apon' -> 'weapon'); küçük OCR hatalarına toleranslı."""
        kt = key.split()
        qt = q.split()
        for i, tok in enumerate(qt):
            last, first = i == len(qt) - 1, i == 0
            ok = False
            for k in kt:
                if k == tok or (last and len(tok) >= 2 and k.startswith(tok)) \
                        or (first and len(tok) >= 3 and k.endswith(tok)) \
                        or (len(tok) >= 4 and len(k) >= 4 and fuzz.ratio(tok, k) >= 80):
                    ok = True
                    break
            if not ok:
                return False
        return True

    def _prefix_keys(self, q: str) -> list[str]:
        """Okunan (kesik) metinle başlayan isimler; kelime bazında, küçük OCR hatalarına toleranslı."""
        qt = q.split()
        if len(qt) < 3 or elen(q) < 12:
            return []
        n = len(qt)
        first = qt[0][:1]
        scored = []
        for k, kt in self._key_tokens:
            if len(kt) <= n or kt[0][:1] != first:
                continue
            sc = fuzz.ratio(q, " ".join(kt[:n]))
            if sc >= 90:
                scored.append((sc, k))
        if not scored:
            return []
        # en iyi eşleşen başlangıçlar: 'AKM' okununca 'AKMS'/'AKMN' listeye girmesin
        top = max(sc for sc, _ in scored)
        return [k for sc, k in scored if sc >= top - 1.5]

    def _variants(self, keys: list[str]) -> tuple:
        variants = []
        for k in keys:
            for iid, lang in self.full[k]:
                if iid not in [v for v, _ in variants]:
                    variants.append((iid, lang))
        if len({self.items[i].name for i, _ in variants if i in self.items}) <= 1:
            return ()          # aslında aynı isim (ör. aynı dogtag): belirsizlik yok
        return tuple(variants)

    def _contained(self, qn: str, edge_only: bool = False) -> Optional[tuple[str, float]]:
        """Boşluksuz okunan metnin içinde geçen en uzun isim (en az 10 etkin karakter).
        Baştan/sondan geçiyorsa metnin yarısını (Latin: %55), ortadaysa %60'ını kaplamalı. (anahtar, oran)"""
        total = elen(qn)
        found = None
        for k in self._nospace_keys:
            if len(k) >= len(qn) or k not in qn:
                continue
            ek = elen(k)
            if ek < 10:
                continue
            ratio = ek / total
            edge = qn.startswith(k) or qn.endswith(k)
            if edge_only and not edge:
                continue
            need = (0.55 if edge_only else 0.5) if edge else 0.6
            if ratio >= need and (not found or ek > found[1]):
                found = (k, ek, ratio)
        return (found[0], found[2]) if found else None

    def _prefix_match(self, q: str) -> Optional[tuple[str, float, tuple]]:
        """Kesik okunmuş isim: okunan metinle BAŞLAYAN isimler. Tek ise o, birden çoksa varyantlar."""
        keys = self._prefix_keys(q)
        if not keys or len(keys) > 12:
            return None
        variants = self._variants(keys)
        return keys[0], 84.0, variants

    # ------------------------------------------------------------------ OCR satırı
    def match_line(self, text: str, deep: bool = True) -> Optional[TextMatch]:
        """deep=True: satır başka yazılarla birleşmişse kelime alt-dizilerini de dener (daha yavaş)."""
        text = text or ""
        if _CRUMB.search(text):
            return None                    # menü yolu, item balonu değil
        sub_ok = deep              # satır başka yazıyla birleşmiş olabilir mi (alt-dizi araması)
        if _COUNT_SUFFIX.search(text):
            # liste/kategori satırı ('... (6)'): sayıyı at; satır kendi başına bir yazı, alt-dizi araması
            # yapılmasın ('Weapon parts & mods (6)' -> 'Weapon parts' olmasın). Kesik isim araması kalır
            # (flea listesinde uzun isimler '...' ile kısalıyor).
            text = _COUNT_SUFFIX.sub("", text)
            sub_ok = False
        q = self._q(text)
        if len(q) < 2:
            return None
        best: Optional[tuple[str, float, str, tuple]] = None   # (anahtar, skor, tür, varyantlar)

        cutoff = 78.0 if elen(q) >= 10 else 86.0
        r = self._resolve(q, self._full_candidates(q, cutoff))
        if deep and (not r or r[1] < 86):
            rp = self._prefix_match(q)          # isim kesik okunmuş olabilir
            if rp:
                r = rp
        if r:
            best = (r[0], r[1], "name", r[2])

        # Boşlukları yanlış okunmuş tam isim (alt-dizi eşleşmesinin önüne geçmeli: 'THICC item case'
        # içindeki 'item case' başka bir itemin adı)
        if not best or best[1] < 97:
            qn = q.replace(" ", "")
            if elen(qn) >= 6:
                hit = None
                if qn in self._nospace:
                    hit = (self._nospace[qn], 98.5)
                else:
                    rn = process.extractOne(qn, self._nospace_keys, scorer=fuzz.ratio, score_cutoff=94)
                    if rn:
                        hit = (self._nospace[rn[0]], float(rn[1]) - 1.5)
                if hit and (not best or hit[1] > best[1]):
                    keys, sc = hit
                    best = (keys[0], sc, "name", self._variants(keys) if len(keys) > 1 else ())

        # Çince/Japonca/Korece: OCR boşluk koymadığı için yandaki etiketle birleşen satır kelimelere
        # bölünemez ('MP-43' + '6B43 屏障-Sh 防弹衣' -> 'MP-436B43屏障-Sh防弹衣'); içinde geçen en uzun tam isim
        # Latin harflerde de OCR yandaki etiketi bitiştirebiliyor ('Armba' + 'Armband (Red)' ->
        # 'ArmbaArmband (Red)'): orada sadece baştaki/sondaki bitişme aranır
        if sub_ok and (not best or best[1] < 90):
            qn = q.replace(" ", "")
            cjk = elen(qn) > len(qn)
            if cjk or len(qn) >= 12:
                hit = self._contained(qn, edge_only=not cjk)
                if hit:
                    k, ratio = hit
                    keys = self._nospace[k]
                    sc = min(97.0, 90.0 + 8.0 * ratio)
                    if not best or sc > best[1]:
                        best = (keys[0], sc, "name", self._variants(keys) if len(keys) > 1 else ())

        # Satır başka yazılarla birleşmiş olabilir: kelime alt-dizilerini de dene
        words = q.split()
        if sub_ok and 3 <= len(words) <= 12 and (not best or best[1] < 95):
            for i in range(len(words)):
                # uzundan kısaya: eşit skorda daha çok yazıyı kapsayan isim kazansın
                # ('... submachine gun Default' varken '... submachine gun' seçilmesin)
                for j in range(min(len(words), i + 9), i + 1, -1):
                    if i == 0 and j == len(words):
                        continue
                    sub = " ".join(words[i:j])
                    if elen(sub) < 8:
                        continue
                    need = max(84.0, (best[1] if best else 0) + 3.0)
                    r = self._resolve(sub, self._full_candidates(sub, need))
                    if r and r[1] - 3.0 > (best[1] if best else 0):
                        best = (r[0], r[1] - 3.0, "name", r[2])

        # Kısa isim (ikonun köşesindeki yazı)
        if q in self.short:
            amb = len({i for i, _ in self.short[q]}) > 1
            s_score = 72.0 if amb else 88.0
            if not best or s_score > best[1]:
                best = (q, s_score, "short", ())
        elif elen(q) >= 5 and (not best or best[1] < 85):
            r = process.extractOne(q, self.short_keys, scorer=fuzz.ratio, score_cutoff=90)
            if r and (not best or r[1] - 8 > best[1]):
                best = (r[0], float(r[1]) - 8, "short", ())

        if not best:
            return None
        key, score, kind, variants = best
        table = self.full if kind == "name" else self.short
        iid, lang, amb = self._pick(table[key])
        if kind == "short":
            amb = amb or len({i for i, _ in table[key]}) > 1
        if variants:
            amb = True
        return TextMatch(iid, kind, lang, key, score, amb, variants)

    # ------------------------------------------------------------------ arama kutusu
    def search(self, text: str, limit: int = 15) -> list[tuple[str, str]]:
        """[(item_id, dil)] döndürür; önce içeren eşleşmeler, sonra yazım hatası toleranslı."""
        q = self._q(text)
        if not q:
            return []
        scored: dict[str, tuple[float, str]] = {}

        def add(iid: str, lang: str, score: float):
            old = scored.get(iid)
            if not old or score > old[0]:
                scored[iid] = (score, lang)

        for table, bonus in ((self.full, 0.0), (self.short, 4.0)):
            for key, entries in table.items():
                pos = key.find(q)
                if pos < 0:
                    continue
                word_start = pos == 0 or key[pos - 1] == " "
                score = 100.0 + bonus - pos * 0.3 - (len(key) - len(q)) * 0.15 + (6 if word_start else 0)
                if key == q:
                    score += 25
                for iid, lang in entries:
                    add(iid, lang, score)
        if len(scored) < limit and elen(q) >= 3:
            for key, sc, _ in process.extract(q, self.full_keys, scorer=fuzz.WRatio, limit=limit * 2,
                                              score_cutoff=70):
                for iid, lang in self.full[key]:
                    add(iid, lang, sc - 30)
        ranked = sorted(scored.items(), key=lambda kv: -kv[1][0])
        return [(iid, lang) for iid, (_, lang) in ranked[:limit]]
