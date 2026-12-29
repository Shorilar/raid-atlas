param([Parameter(Mandatory=$true)][string]$App)
$ErrorActionPreference = 'Stop'
$source = $PSScriptRoot
Push-Location -LiteralPath $App
$previousPath = $env:Path
try {
    $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
    $runner = @'
import ctypes, os, pathlib, runpy, sys
root = pathlib.Path.cwd()
runtime = root / "runtime"
assert sys.flags.isolated and pathlib.Path(sys.executable).parent == runtime
assert all(pathlib.Path(p).resolve().is_relative_to(root) for p in sys.path)
def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise AssertionError("Unexpected network access")
sys.addaudithook(offline)
import onnxruntime
for name in ("msvcp140.dll", "msvcp140_1.dll"):
    path = ctypes.create_unicode_buffer(32768)
    assert ctypes.windll.kernel32.GetModuleFileNameW(ctypes.c_void_p(ctypes.WinDLL(name)._handle), path, len(path))
    assert pathlib.Path(path.value).parent == runtime, path.value
if sys.argv[1] == "items":
    sys.argv = ["ocr.bridge", "pve", "--test"]
    runpy.run_module("ocr.bridge",run_name="__main__")
else:
    runpy.run_path(sys.argv[1],run_name="__main__")
'@
    foreach ($check in @("items","$source\exits_ocr.py","$source\exit_schedule.py","$source\bridge_exits.py")) {
        $runner | & ".\runtime\python.exe" -B -u -X utf8 - $check
        if ($LASTEXITCODE) {throw "Portable OCR check failed for $check"}
    }
} finally {
    $env:Path = $previousPath
    Pop-Location
}
