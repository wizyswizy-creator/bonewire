# Turns assets/bonewire-loop.gif into the silent video that Setup plays while it installs.
# Windows' own animation control plays it, and that only accepts plain 8-bit AVI files.
import struct, sys
from PIL import Image, ImageSequence
gif, out, W, H = sys.argv[1], sys.argv[2], 200, 174
frames = []
for f in ImageSequence.Iterator(Image.open(gif)):
    g = f.convert("L").resize((W, H), Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM)
    frames.append(g.tobytes())  # W is a multiple of 4, so rows need no padding.
size, n, us = W * H, len(frames), 100000
chunk = lambda t, d: t + struct.pack("<I", len(d)) + d + b"\0" * (len(d) % 2)
lst = lambda t, d: chunk(b"LIST", t + d)
avih = struct.pack("<14I", us, size * 10, 0, 0x10, n, 0, 1, size, W, H, 0, 0, 0, 0)
strh = b"vids" + b"DIB " + struct.pack("<IHHIIIIIIIIhhhh", 0, 0, 0, 0, us, 1000000, 0, n, size, 0xFFFFFFFF, 0, 0, 0, W, H)
strf = struct.pack("<IiiHHIIiiII", 40, W, H, 1, 8, 0, size, 0, 0, 256, 0) + b"".join(bytes((i, i, i, 0)) for i in range(256))
movi, index, at = b"", b"", 4
for f in frames:
    c = chunk(b"00db", f)
    index += b"00db" + struct.pack("<III", 0x10, at, len(f)); at += len(c); movi += c
body = lst(b"hdrl", chunk(b"avih", avih) + lst(b"strl", chunk(b"strh", strh) + chunk(b"strf", strf))) + lst(b"movi", movi) + chunk(b"idx1", index)
open(out, "wb").write(chunk(b"RIFF", b"AVI " + body))
