"""Build the Windows OCR runtime. Only the build machine needs Python with pip."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "cache" / "ocr-build"
WHEELS = CACHE / "wheels"
LOCK = ROOT / "ocr" / "windows-x64.txt"
URL = "https://www.python.org/ftp/python/3.13.17/python-3.13.17-embed-amd64.zip"
SHA256 = "9e35319bffedab8b36ad44d8f377cb4f1733bcec257a0b6d04d94f01486ddb38"
MODELS = {
    "PP-OCRv6_det_small.onnx": "090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f",
    "PP-OCRv6_rec_small.onnx": "6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884",
    "ch_ppocr_mobile_v2.0_cls_mobile.onnx": "e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c",
}


def verify(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"SHA-256 mismatch: {path.name}")


def build(out):
    if sys.platform != "win32" or sys.version_info[:2] != (3, 13) or sys.maxsize < 2**32:
        raise RuntimeError("Use Windows Python 3.13 x64 to build the release")
    WHEELS.mkdir(parents=True, exist_ok=True)
    archive = CACHE / "python.zip"
    if not archive.exists():
        part = archive.with_suffix(".part")
        with urllib.request.urlopen(URL, timeout=90) as response, part.open("wb") as dest:
            shutil.copyfileobj(response, dest)
        verify(part, SHA256)
        part.replace(archive)
    verify(archive, SHA256)
    pip = [sys.executable, "-m", "pip", "--disable-pip-version-check"]
    options = ["--only-binary=:all:", "--require-hashes", "-r", str(LOCK)]
    subprocess.run(pip + ["download", "-q", "-d", str(WHEELS), *options], check=True)
    out.mkdir(parents=True, exist_ok=False)
    with zipfile.ZipFile(archive) as z:
        z.extractall(out)
    # Isolated embeddable Python ignores PYTHONPATH, registry and user site packages.
    (out / "python313._pth").write_text("python313.zip\n.\nLib/site-packages\n..\n", encoding="ascii")
    libs = out / "Lib" / "site-packages"
    with tempfile.TemporaryDirectory(dir=CACHE) as stage:
        subprocess.run(pip + ["install", "-q", "--no-index", "--find-links", str(WHEELS),
                              "--no-compile", "--target", stage, *options], check=True)
        # Keep package metadata and licenses, skip console entry points with build paths.
        shutil.copytree(stage, libs, ignore=lambda directory, names:
                        {"bin", "Scripts"} if Path(directory) == Path(stage) else set())
    for dll in ("msvcp140.dll", "msvcp140_1.dll"):
        (libs / dll).replace(out / dll)
    for name, digest in MODELS.items():
        verify(libs / "rapidocr" / "models" / name, digest)
    notices = libs / "rapidocr-3.10.0.dist-info" / "licenses"
    for notice in ("LICENSE", "MODEL_LICENSES.md"):
        shutil.copy2(notices / notice, out / ("RapidOCR-" + notice))
    subprocess.run([out / "python.exe", "-B", "-X", "utf8", "-c",
                    "from ocr.scanner import Scanner; Scanner(720,200,threads=3).init_engine()"],
                   cwd=out.parent, check=True)


if __name__ == "__main__":
    build(Path(sys.argv[1]).resolve())
