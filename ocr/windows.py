"""Windows'a özel küçük yardımcılar: DPI, imleç konumu, global kısayollar, tıklama geçiren overlay.

Windows dışında (test ortamı) hepsi zararsız boş işlemlere düşer.
"""
from __future__ import annotations

import logging
import sys
import threading
from typing import Callable, Optional

log = logging.getLogger(__name__)
IS_WIN = sys.platform == "win32"

if IS_WIN:
    import ctypes
    from ctypes import wintypes as wt

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    user32.GetCursorPos.argtypes = [ctypes.POINTER(wt.POINT)]
    user32.GetCursorPos.restype = wt.BOOL
    user32.GetForegroundWindow.restype = wt.HWND
    user32.GetWindowThreadProcessId.argtypes = [wt.HWND, ctypes.POINTER(wt.DWORD)]
    user32.GetWindowThreadProcessId.restype = wt.DWORD
    user32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
    user32.GetWindowRect.restype = wt.BOOL
    user32.GetCursorInfo.argtypes = [ctypes.c_void_p]
    user32.GetCursorInfo.restype = wt.BOOL
def set_dpi_awareness() -> None:
    """Ekran koordinatları gerçek piksel olsun diye (ölçekli ekranlarda imleç/ekran görüntüsü uyumu)."""
    if not IS_WIN:
        return
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
        return
    except Exception:
        pass
    try:
        ctypes.windll.user32.SetProcessDPIAware()
    except Exception:
        pass


def get_cursor_pos(fallback: Optional[Callable[[], tuple]] = None) -> tuple[int, int]:
    if IS_WIN:
        pt = wt.POINT()
        if user32.GetCursorPos(ctypes.byref(pt)):
            return int(pt.x), int(pt.y)
    if fallback:
        return fallback()
    return 0, 0


def cursor_visible() -> bool:
    """Fare imleci ekranda görünüyor mu? (Raid'de, envanter kapalıyken oyun imleci gizler.)"""
    if not IS_WIN:
        return True
    try:
        class _CI(ctypes.Structure):
            _fields_ = [("cbSize", wt.DWORD), ("flags", wt.DWORD), ("hCursor", wt.HANDLE),
                        ("ptScreenPos", wt.POINT)]
        ci = _CI()
        ci.cbSize = ctypes.sizeof(_CI)
        if not user32.GetCursorInfo(ctypes.byref(ci)):
            return True
        return bool(ci.flags & 1) and bool(ci.hCursor)
    except Exception:
        return True


class GameWindow:
    """Ön plandaki pencere Escape from Tarkov mu, imleç onun içinde mi?

    Oyun sürecine hiçbir şekilde bağlanmaz (tutamaç açmaz): ön plandaki pencerenin süreç numarası,
    Windows'un süreç listesindeki 'EscapeFromTarkov.exe' ile karşılaştırılır."""

    EXE = "escapefromtarkov.exe"

    def __init__(self):
        self._pids: set = set()
        self._names: dict = {}
        self._snap_time = 0.0
        self._own = None

    def _snapshot(self) -> None:
        import os
        import time
        self._snap_time = time.monotonic()
        self._own = os.getpid()
        names = {}
        try:
            class _PE(ctypes.Structure):
                _fields_ = [("dwSize", wt.DWORD), ("cntUsage", wt.DWORD), ("th32ProcessID", wt.DWORD),
                            ("th32DefaultHeapID", ctypes.c_size_t), ("th32ModuleID", wt.DWORD),
                            ("cntThreads", wt.DWORD), ("th32ParentProcessID", wt.DWORD),
                            ("pcPriClassBase", ctypes.c_long), ("dwFlags", wt.DWORD),
                            ("szExeFile", wt.WCHAR * 260)]
            k32 = kernel32
            k32.CreateToolhelp32Snapshot.argtypes = [wt.DWORD, wt.DWORD]
            k32.CreateToolhelp32Snapshot.restype = wt.HANDLE
            k32.Process32FirstW.argtypes = [wt.HANDLE, ctypes.POINTER(_PE)]
            k32.Process32FirstW.restype = wt.BOOL
            k32.Process32NextW.argtypes = [wt.HANDLE, ctypes.POINTER(_PE)]
            k32.Process32NextW.restype = wt.BOOL
            k32.CloseHandle.argtypes = [wt.HANDLE]
            snap = k32.CreateToolhelp32Snapshot(0x2, 0)         # TH32CS_SNAPPROCESS
            if not snap or snap == wt.HANDLE(-1).value:
                return
            try:
                pe = _PE()
                pe.dwSize = ctypes.sizeof(_PE)
                ok = k32.Process32FirstW(snap, ctypes.byref(pe))
                while ok:
                    names[int(pe.th32ProcessID)] = pe.szExeFile.lower()
                    ok = k32.Process32NextW(snap, ctypes.byref(pe))
            finally:
                k32.CloseHandle(snap)
        except Exception:
            log.debug("süreç listesi alınamadı", exc_info=True)
        self._names = names
        self._pids = {pid for pid, n in names.items() if n == self.EXE}

    def state(self, pos: tuple) -> str:
        """'oyun' (oyun önde ve imleç içinde), 'dışarıda' (oyun önde, imleç başka ekranda),
        'kapalı' (oyun önde değil)."""
        if not IS_WIN:
            return "oyun"
        import time
        try:
            hwnd = user32.GetForegroundWindow()
            if not hwnd:
                return "kapalı"
            pid = wt.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            pid = int(pid.value)
            if pid == self._own:
                return "kapalı"
            if pid not in self._pids:
                # yeni bir pencere öne geldiyse listeyi tazele (en fazla saniyede bir)
                if pid not in self._names and time.monotonic() - self._snap_time > 1.0:
                    self._snapshot()
                if pid not in self._pids:
                    return "kapalı"
            r = wt.RECT()
            if user32.GetWindowRect(hwnd, ctypes.byref(r)):
                x, y = pos
                if not (r.left <= x < r.right and r.top <= y < r.bottom):
                    return "dışarıda"
            return "oyun"
        except Exception:
            return "kapalı"
