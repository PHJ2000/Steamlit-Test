"""Distribute checked artifacts without copying any user-created documents."""

from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from tools.examples import files


def package():
    path = Path("dist/Charim-1.0.0.zip")
    path.parent.mkdir(exist_ok=True)
    contents = {}
    for name in [
        "Charim.html",
        "README.md",
        "THIRD_PARTY_NOTICES.txt",
        "app.py",
        "charim.py",
        "steamlitapp.py",
        "requirements.txt",
        ".streamlit/config.toml",
        "examples/hello.py",
        "docs/studio.png",
        "docs/app.png",
        "docs/sharing.png",
    ]:
        contents[name] = Path(name).read_bytes()
    for name, body in files():
        if Path(name).read_bytes() != body:
            raise SystemExit("예제 생성 결과를 다시 확인하세요.")
        if not name.startswith("web/"):
            contents[name] = body
    contents["examples/report.html"] = Path("work/report.html").read_bytes()
    contents["examples/application.zip"] = Path("work/report.zip").read_bytes()
    contents["SHA256SUMS.txt"] = "".join(
        sha256(value).hexdigest() + "  " + name + "\n" for name, value in sorted(contents.items())
    ).encode()
    with ZipFile(path, "w") as zf:
        for name, body in sorted(contents.items()):
            info = ZipInfo("Charim/" + name, date_time=(2000, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            zf.writestr(info, body, compress_type=ZIP_DEFLATED, compresslevel=8)
    print(path, path.stat().st_size)


if __name__ == "__main__":
    package()
