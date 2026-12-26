#!/usr/bin/env python3
"""Generate committed SVG sources for favicon, Apple touch icon, and OG card."""

from pathlib import Path

OUT = Path(__file__).resolve().parent

COBALT = "#1E4ED8"
GOLD = "#F4C95D"
INK = "#141B26"
MUTED = "#5B6879"
PAPER = "#FFFFFF"

NOTE_PATH = "M18 20.5A3.5 3.5 0 0 1 21.5 17h21a3.5 3.5 0 0 1 3.5 3.5v16.2a3.5 3.5 0 0 1-1.02 2.47l-7.81 7.81A3.5 3.5 0 0 1 34.7 48H21.5A3.5 3.5 0 0 1 18 44.5v-24Z"
FOLD_PATH = "M44 40h-6.5a3.5 3.5 0 0 0-3.5 3.5V48"
LINES_PATH = "M24.5 25.5h15M24.5 31h11"


def mark_body(stroke: str) -> str:
    return f"""    <path d="{NOTE_PATH}" fill="{PAPER}"/>
    <path d="{FOLD_PATH}" fill="none" stroke="{stroke}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="{LINES_PATH}" stroke="{stroke}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="45" cy="18" r="7" fill="{GOLD}"/>"""


def mark_svg() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="18" fill="{COBALT}"/>
{mark_body(COBALT)}
</svg>
"""


def apple_touch_icon_svg() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
  <rect width="180" height="180" fill="{COBALT}"/>
  <g transform="translate(26 31) scale(2)">
{mark_body(COBALT)}
  </g>
</svg>
"""


def og_image_svg() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <clipPath id="cardClip">
      <rect x="744" y="130" width="400" height="420" rx="34"/>
    </clipPath>
  </defs>

  <rect width="1200" height="630" fill="#F3F6FB"/>
  <circle cx="1128" cy="60" r="170" fill="#E4EBF7"/>
  <circle cx="60" cy="610" r="120" fill="#E9EFF9"/>

  <g transform="translate(72 72) scale(1.375)">
    <rect width="64" height="64" rx="18" fill="{COBALT}"/>
{mark_body(COBALT)}
  </g>

  <text x="72" y="270" font-family="Liberation Serif, Georgia, serif" font-size="108" font-weight="700" letter-spacing="-3" fill="{INK}">catatan</text>
  <circle cx="450" cy="238" r="10" fill="{GOLD}"/>

  <text x="72" y="340" font-family="Liberation Sans, sans-serif" font-size="32" font-weight="700" fill="{COBALT}">Microblog pribadi Tigefa.</text>
  <text x="72" y="394" font-family="Liberation Sans, sans-serif" font-size="25" fill="{MUTED}">Tulis pendek, simpan yang penting,</text>
  <text x="72" y="432" font-family="Liberation Sans, sans-serif" font-size="25" fill="{MUTED}">ekspor kapan saja.</text>

  <path d="M72 532h76" stroke="{GOLD}" stroke-width="5" stroke-linecap="round"/>
  <text x="168" y="540" font-family="Liberation Sans, sans-serif" font-size="24" font-weight="700" fill="{INK}">tigefa.top</text>

  <rect x="760" y="154" width="400" height="420" rx="34" fill="#DDE5F0"/>
  <rect x="744" y="130" width="400" height="420" rx="34" fill="{PAPER}"/>

  <g clip-path="url(#cardClip)">
    <rect x="744" y="130" width="400" height="128" fill="{COBALT}"/>
    <g transform="translate(792 160) scale(0.9)">
{mark_body(COBALT)}
    </g>
    <circle cx="1082" cy="176" r="22" fill="{GOLD}"/>

    <rect x="786" y="306" width="248" height="20" rx="10" fill="#D9E1EB"/>
    <rect x="786" y="347" width="312" height="20" rx="10" fill="#E7ECF4"/>
    <rect x="786" y="388" width="196" height="20" rx="10" fill="#E7ECF4"/>
    <rect x="786" y="450" width="120" height="12" rx="6" fill="{GOLD}"/>

    <circle cx="1080" cy="482" r="32" fill="{COBALT}"/>
    <path d="M1066 482l10 10 20-22" fill="none" stroke="{PAPER}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </g>

  <circle cx="1140" cy="112" r="18" fill="{GOLD}"/>
</svg>
"""


def main() -> None:
    files = {
        "mark.svg": mark_svg(),
        "apple-touch-icon.svg": apple_touch_icon_svg(),
        "og-image.svg": og_image_svg(),
    }
    for name, content in files.items():
        (OUT / name).write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
