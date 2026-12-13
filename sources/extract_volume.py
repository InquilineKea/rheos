"""Pack the depth sequence of Ueda et al., Sci Rep (2019), Supplementary Movie 1.

CC BY 4.0, https://doi.org/10.1038/s41598-019-47213-5. The AVI contains
JPEGs with already merged SHG/TPAF display colors, not raw microscope channels.
"""

import hashlib
import io
import struct
import urllib.request
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parent
URL = ("https://static-content.springer.com/esm/art%3A10.1038%2F"
       "s41598-019-47213-5/MediaObjects/41598_2019_47213_MOESM1_ESM.avi")
SHA256 = "e13a2ec22c6d51f583a8a66d091352bb7e1ab27ea3936ebf26a49f45adbe65c0"
SIDE = 224


def main():
    movie = ROOT / "dermis-2019-movie1.avi"
    if movie.exists():
        data = movie.read_bytes()
    else:
        with urllib.request.urlopen(URL, timeout=90) as response:
            data = response.read(89_000_000)
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("Unexpected movie. Check source and frame layout.")

    position = data.index(b"movi") + 4
    atlas = Image.new("RGB", (16 * SIDE, 12 * SIDE))
    for frame in range(192):
        kind, length = struct.unpack_from("<4sI", data, position)
        position += 8
        if kind != b"00dc":
            raise ValueError(f"Unexpected video chunk at frame {frame}")
        with Image.open(io.BytesIO(data[position:position + length])) as source:
            if source.size != (1536, 1536):
                raise ValueError("Unexpected frame size")
            tile = source.resize((SIDE, SIDE), Image.LANCZOS)
            atlas.paste(tile, ((frame % 16) * SIDE, (frame // 16) * SIDE))
        position += length + length % 2
    atlas.save(ROOT / "dermis-atlas.jpg", quality=91, subsampling=0, optimize=True)


if __name__ == "__main__":
    main()
