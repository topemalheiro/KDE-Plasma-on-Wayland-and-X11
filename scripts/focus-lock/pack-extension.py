#!/usr/bin/env python3
"""Pack the extension folder for both browser families.

  pack-extension.py SRC_DIR KEY.pem OUT_DIR

Writes OUT_DIR/focus-lock.crx (Chromium's CRX3, signed with KEY.pem, whose
public key fixes the extension ID), OUT_DIR/focus-lock.xpi (the same zip, for
Firefox) and OUT_DIR/id (the Chromium extension ID). Uses the openssl command
for the RSA parts, so it needs no Python packages.
"""
import hashlib
import io
import os
import subprocess
import sys
import zipfile


def zip_dir(src):
    """A zip of src with fixed timestamps, so the same files give the same bytes."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for root, dirs, files in os.walk(src):
            dirs.sort()
            for name in sorted(files):
                path = os.path.join(root, name)
                info = zipfile.ZipInfo(os.path.relpath(path, src), date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                with open(path, "rb") as f:
                    z.writestr(info, f.read())
    return buf.getvalue()


def varint(n):
    out = bytearray()
    while True:
        byte = n & 0x7F
        n >>= 7
        out.append(byte | (0x80 if n else 0))
        if not n:
            return bytes(out)


def field(number, data):
    """A length-delimited protobuf field."""
    return varint(number << 3 | 2) + varint(len(data)) + data


def main(src, key, out):
    payload = zip_dir(src)
    public = subprocess.run(["openssl", "rsa", "-in", key, "-pubout", "-outform", "DER"],
                            capture_output=True, check=True).stdout
    crx_id = hashlib.sha256(public).digest()[:16]
    signed_data = field(1, crx_id)  # SignedData { crx_id }
    message = b"CRX3 SignedData\x00" + len(signed_data).to_bytes(4, "little") + signed_data + payload
    signature = subprocess.run(["openssl", "dgst", "-sha256", "-sign", key],
                               input=message, capture_output=True, check=True).stdout
    # CrxFileHeader { sha256_with_rsa = 2: { public_key = 1, signature = 2 }, signed_header_data = 10000 }
    header = field(2, field(1, public) + field(2, signature)) + field(10000, signed_data)
    crx = b"Cr24" + (3).to_bytes(4, "little") + len(header).to_bytes(4, "little") + header + payload
    ext_id = "".join("abcdefghijklmnop"[b >> 4] + "abcdefghijklmnop"[b & 15] for b in crx_id)

    os.makedirs(out, exist_ok=True)
    for name, data in (("focus-lock.crx", crx), ("focus-lock.xpi", payload), ("id", ext_id.encode() + b"\n")):
        with open(os.path.join(out, name), "wb") as f:
            f.write(data)
    print(ext_id)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
