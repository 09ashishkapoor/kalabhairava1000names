"""Generate the site's square favicon set from the shared Kali artwork.

Run from the repository root:  python scripts/generate_favicons.py

The master image comes from the sister site (kakar_adi_kali_sahasranama), so
both sites share one favicon. It replaces the old icons, which were a wide
landscape background cropped to a square: at 16-32px the deity read as a dark
pink smudge and Google Search showed a blank/broken site icon.

The master is 512x512 and already cropped tight on the face, so every size is a
direct high-quality downscale. Output sizes follow Google's favicon guidance
(square PNGs at multiples of 48px) while keeping the legacy 16/32 entries that
browsers request.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "favicon-kalabhairava-512.png"
OUT = ROOT / "public"

# Sizes written as standalone PNG files (browsers + Google Search).
PNG_SIZES = {
    "favicon-16.png": 16,
    "favicon-32.png": 32,
    "favicon-48.png": 48,
    "favicon-96.png": 96,
    "favicon-192.png": 192,
    "favicon-512.png": 512,
    "apple-touch-icon.png": 180,
}

# Entries embedded in favicon.ico (legacy browsers and feed readers). No 256px
# entry: it would bloat the file past 200 KB for no visible benefit, since the
# PNG set above already covers large sizes.
ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64)]


def resized(master: Image.Image, size: int) -> Image.Image:
    return master.resize((size, size), Image.LANCZOS)


def main() -> None:
    master = Image.open(SOURCE).convert("RGBA")

    for filename, size in PNG_SIZES.items():
        resized(master, size).save(OUT / filename, format="PNG", optimize=True)

    master.save(OUT / "favicon.ico", format="ICO", sizes=ICO_SIZES)

    for name in ["favicon.ico", *PNG_SIZES]:
        print(f"wrote public/{name}")


if __name__ == "__main__":
    main()
