"""Create the versioned Mac app metadata and Retina icon from Crust's artwork."""
from pathlib import Path
import plistlib
import struct
import sys

contents = Path(sys.argv[1]) / "Contents"
version = sys.argv[2]
info = {
    "CFBundleName": "Crust",
    "CFBundleDisplayName": "Crust",
    "CFBundleDevelopmentRegion": "en",
    "CFBundleIdentifier": "io.github.y4ylop.Crust",
    "CFBundleExecutable": "Crust",
    "CFBundleIconFile": "Crust.icns",
    "CFBundleInfoDictionaryVersion": "6.0",
    "CFBundlePackageType": "APPL",
    "CFBundleShortVersionString": version,
    "CFBundleVersion": version,
    "LSApplicationCategoryType": "public.app-category.productivity",
    "LSMinimumSystemVersion": "10.13",
    "LSMinimumSystemVersionByArchitecture": {"x86_64": "10.13", "arm64": "11.0"},
    "LSUIElement": True,
    "NSHighResolutionCapable": True,
}
(contents / "Info.plist").write_bytes(plistlib.dumps(info))


def chunk(kind, data):
    return struct.pack(">4sI", kind, 8 + len(data)) + data


sizes = {b"icp4": 16, b"icp5": 32, b"icp6": 64, b"ic07": 128,
         b"ic08": 256, b"ic09": 512, b"ic10": 1024, b"ic11": 32,
         b"ic12": 64, b"ic13": 256, b"ic14": 512}
icons = []
for key, size in sizes.items():
    source = Path(f"ui/branding/icon{size}.png")
    png = source.read_bytes()
    if png[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack_from(">II", png, 16) != (size, size):
        raise ValueError(f"Wrong icon size or format in {source}")
    icons.append(chunk(key, png))
(contents / "Resources" / "Crust.icns").write_bytes(chunk(b"icns", b"".join(icons)))
