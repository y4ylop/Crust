"""Check the two Mach-O slices and ad hoc integrity hashes on a cross builder.

This packaging check makes no claim about publisher identity or Gatekeeper.
On a Mac use the system codesign tool.
"""
import hashlib
from pathlib import Path
import plistlib
from struct import unpack_from
import sys


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def sha(data):
    return hashlib.sha256(data).digest()


def check_slice(data, cpu, minimum, info, resources):
    magic, arch, _, kind, commands = unpack_from("<5I", data)
    require((magic, arch, kind) == (0xfeedfacf, cpu, 2), "Unexpected Mach-O header")
    pos, version, signature = 32, None, None
    for _ in range(commands):
        cmd, size = unpack_from("<II", data, pos)
        if cmd == 0x24:  # LC_VERSION_MIN_MACOSX
            version, = unpack_from("<I", data, pos + 8)
        if cmd == 0x32:  # LC_BUILD_VERSION
            platform, version = unpack_from("<II", data, pos + 8)
            require(platform == 1, "Not a macOS binary")
        if cmd == 0x1d:  # LC_CODE_SIGNATURE
            signature, = unpack_from("<I", data, pos + 8)
        pos += size
    require(version == minimum, f"Unexpected deployment target {version}")
    require(signature, "Missing signature")
    magic, _, count = unpack_from(">III", data, signature)
    require(magic == 0xfade0cc0, "Bad signature container")
    blobs = {}
    for i in range(count):
        slot, offset = unpack_from(">II", data, signature + 12 + i * 8)
        start = signature + offset
        length, = unpack_from(">I", data, start + 4)
        blobs[slot] = data[start:start + length]
    directory = blobs[0]
    magic, _, _, flags, hashes, _, slots, pages, limit, width, algorithm, _, shift = unpack_from(">9I4B", directory)
    require(magic == 0xfade0c02 and flags & 2, "Expected an ad hoc code directory")
    require(width == 32 and algorithm == 2 and slots >= 3, "Expected SHA-256 hashes")
    step = 1 << shift
    require(limit == signature and pages == (limit + step - 1) // step, "Incomplete code coverage")
    for index, source in enumerate([info, blobs[2], resources], 1):
        start = hashes - width * index
        require(directory[start:start + width] == sha(source), f"Changed special slot {index}")
    for page in range(pages):
        start = hashes + width * page
        block = data[page * step:min(limit, (page + 1) * step)]
        require(directory[start:start + width] == sha(block), f"Changed page {page}")
    print(f"Checked {pages} pages, deployment target and resources for CPU {cpu:#x}")


def check(contents):
    info = (contents / "Info.plist").read_bytes()
    meta = plistlib.loads(info)
    require(meta["LSMinimumSystemVersion"] == "10.13", "Wrong minimum system version")
    resources = (contents / "_CodeSignature/CodeResources").read_bytes()
    icon = "Resources/" + meta["CFBundleIconFile"]
    require(plistlib.loads(resources)["files2"][icon]["hash2"] == sha((contents / icon).read_bytes()),
            "App icon checksum mismatch")
    path = contents / "MacOS" / meta["CFBundleExecutable"]
    require(path.stat().st_mode & 0o111, "Launcher missing executable permission")
    data = path.read_bytes()
    require(unpack_from(">II", data) == (0xcafebabe, 2), "Expected a universal binary")
    versions = {0x01000007: 0x0a0d00, 0x0100000c: 0x0b0000}
    for i in range(2):
        cpu, _, offset, size, align = unpack_from(">5I", data, 8 + i * 20)
        require(offset % (1 << align) == 0 and offset + size <= len(data), "Bad slice offset")
        check_slice(data[offset:offset + size], cpu, versions.pop(cpu), info, resources)


if __name__ == "__main__":
    check(Path(sys.argv[1]) / "Contents")
