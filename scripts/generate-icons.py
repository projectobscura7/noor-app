#!/usr/bin/env python3
"""Generate Noor PWA icons."""
import os, math
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = "/home/z/my-project/public/icons"
os.makedirs(OUT_DIR, exist_ok=True)

EMERALD_DARK = (5, 150, 105)
EMERALD_LIGHT = (52, 211, 153)
TEAL_DARK = (2, 44, 34)
GOLD = (252, 211, 77)
WHITE = (255, 255, 255)

def draw_noor_icon(size, maskable=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if maskable:
        for r in range(size, 0, -2):
            t = r / size
            color = (int(EMERALD_DARK[0]*t+TEAL_DARK[0]*(1-t)), int(EMERALD_DARK[1]*t+TEAL_DARK[1]*(1-t)), int(EMERALD_DARK[2]*t+TEAL_DARK[2]*(1-t)), 255)
            draw.ellipse([0,0,r*2,r*2] if r*2<=size else [0,0,size,size], fill=color)
    cx, cy = size//2, size//2
    scale = 0.70 if maskable else 0.85
    icon_size = int(size*scale)
    ring_radius = int(icon_size*0.46)
    draw.ellipse([cx-ring_radius,cy-ring_radius,cx+ring_radius,cy+ring_radius], outline=EMERALD_LIGHT if maskable else EMERALD_DARK, width=max(2,size//64))
    moon_r = int(icon_size*0.32)
    moon_cx = cx + int(icon_size*0.04)
    moon_cy = cy
    moon_mask = Image.new("L", (size, size), 0)
    moon_draw = ImageDraw.Draw(moon_mask)
    moon_draw.ellipse([moon_cx-moon_r,moon_cy-moon_r,moon_cx+moon_r,moon_cy+moon_r], fill=255)
    cut_r = int(moon_r*0.78)
    moon_draw.ellipse([moon_cx+int(moon_r*0.18)-cut_r,moon_cy-cut_r,moon_cx+int(moon_r*0.18)+cut_r,moon_cy+cut_r], fill=0)
    img.paste(EMERALD_LIGHT if maskable else EMERALD_DARK, (0,0), moon_mask)
    star_cx = moon_cx - int(moon_r*0.55)
    star_cy = moon_cy
    star_r = int(moon_r*0.28)
    coords = []
    for i in range(10):
        angle = math.pi/2 + i*math.pi/5
        radius = star_r if i%2==0 else star_r*0.4
        coords.append((star_cx+radius*math.cos(angle), star_cy-radius*math.sin(angle)))
    draw.polygon(coords, fill=GOLD)
    return img

for size in [192, 512]:
    draw_noor_icon(size, maskable=False).save(os.path.join(OUT_DIR, f"icon-{size}.png"))
    draw_noor_icon(size, maskable=True).save(os.path.join(OUT_DIR, f"icon-{size}-maskable.png"))

draw_noor_icon(180, maskable=True).save(os.path.join(OUT_DIR, "apple-touch-icon.png"))
draw_noor_icon(32, maskable=False).save(os.path.join(OUT_DIR, "favicon-32.png"))
print("Icons generated")
