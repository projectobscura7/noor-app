// One-off asset pipeline: transform the NASA Hubble galaxy
// full-res download into web-ready background files.
// Run from the noor-app project root (sharp is a project dep).
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const SRC = "C:\\Users\\KAMI's PC\\kanban-board\\galaxy-orig.jpg";
const OUT_DIR = "C:\\Users\\KAMI's PC\\kanban-board\\noor-app7 27 2026\\public\\galaxy";

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const meta = await sharp(SRC).metadata();
  console.log("source:", meta.width + "x" + meta.height, meta.format, Math.round(meta.size / 1024) + "KB");

  const jobs = [
    // Desktop-quality JPEG — the primary background
    { name: "galaxy-2560.jpg", width: 2560, format: "jpeg", quality: 82 },
    // Lighter JPEG for small screens / slow connections
    { name: "galaxy-1600.jpg", width: 1600, format: "jpeg", quality: 74 },
    // WebP for modern browsers (smaller at equal quality)
    { name: "galaxy-2560.webp", width: 2560, format: "webp", quality: 80 },
  ];

  for (const j of jobs) {
    const outPath = path.join(OUT_DIR, j.name);
    const buf = await sharp(SRC)
      .resize({ width: j.width, withoutEnlargement: true })
      .flatten({ background: { r: 3, g: 2, b: 8 } })
      .toFormat(j.format, { quality: j.quality })
      .toBuffer();
    fs.writeFileSync(outPath, buf);
    console.log("wrote", j.name, Math.round(buf.length / 1024) + "KB");
  }
  console.log("done");
}

main().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});