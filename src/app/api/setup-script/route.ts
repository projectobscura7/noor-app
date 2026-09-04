import { NextResponse } from 'next/server';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

export async function GET() {
  try {
    const projectRoot = process.cwd();

    // Read package.json to embed directly in the script
    const packageJson = readFileSync(join(projectRoot, 'package.json'), 'utf-8');

    // Create a tar.gz of the project source files, excluding unnecessary items
    // Then base64 encode it (no line wrapping with -w0)
    const tarBase64 = execSync(
      `tar -czf - ` +
      `src/ prisma/ ` +
      `--exclude='src/app/download' ` +
      `next.config.ts tsconfig.json postcss.config.mjs eslint.config.mjs components.json tailwind.config.ts ` +
      `--exclude='node_modules' --exclude='.next' --exclude='.git' ` +
      `--exclude='skills' --exclude='tool-results' --exclude='upload' ` +
      `--exclude='dev.log' --exclude='*.db' --exclude='*.zip' ` +
      `--exclude='*.png' --exclude='*.jpg' --exclude='*.jpeg' --exclude='*.gif' --exclude='*.webp' ` +
      `--exclude='*.lock' ` +
      `2>/dev/null | base64 -w0`,
      {
        cwd: projectRoot,
        maxBuffer: 50 * 1024 * 1024, // 50MB buffer for large base64
        encoding: 'utf-8',
      }
    );

    // Build the self-contained bash setup script
    const script = `#!/bin/bash
set -e

# ╔══════════════════════════════════════════════════════════════╗
# ║           Noor Islamic App — Project Setup Script            ║
# ║  Paste into terminal: bash > setup-noor.sh                  ║
# ║  Then run: bash setup-noor.sh                               ║
# ╚══════════════════════════════════════════════════════════════╝

echo ""
echo "  ✨ Noor Islamic App — Self-Extracting Setup ✨"
echo ""

PROJECT_DIR="noor-app"

# Check if directory already exists
if [ -d "$PROJECT_DIR" ]; then
  echo "⚠️  Directory '$PROJECT_DIR' already exists."
  read -p "   Delete it and recreate? [y/N] " confirm
  if [[ "$confirm" =~ ^[Yy]$ ]]; then
    rm -rf "$PROJECT_DIR"
  else
    echo "   Aborting. Rename or remove '$PROJECT_DIR' first."
    exit 1
  fi
fi

mkdir -p "$PROJECT_DIR"
cd "$PROJECT_DIR"

echo "📁 Creating project directory: $PROJECT_DIR"
echo ""

# ── Step 1: Write package.json ──────────────────────────────────
echo "📦 Writing package.json..."
cat > package.json << 'PKGJSON_EOF'
${packageJson}
PKGJSON_EOF

# ── Step 2: Decode and extract source files ─────────────────────
echo "📂 Extracting project files..."
base64 -d << 'B64_EOF' | tar -xzf -
${tarBase64}
B64_EOF

# ── Step 3: Create necessary directories ────────────────────────
echo "🗂️  Creating directories..."
mkdir -p public/books
mkdir -p db

# ── Step 4: Write environment file ──────────────────────────────
echo "🔧 Writing .env.local..."
cat > .env.local << 'ENV_EOF'
DATABASE_URL="file:./db/noor.db"
ENV_EOF

# ── Step 5: Install dependencies ────────────────────────────────
echo ""
echo "⬇️  Installing dependencies (this may take a moment)..."
npm install

# ── Step 6: Generate Prisma client & push schema ────────────────
echo "🗃️  Setting up database..."
npx prisma generate
npx prisma db push

echo ""
echo "════════════════════════════════════════════════════════════"
echo "  ✅ Setup complete!"
echo ""
echo "  To start the development server, run:"
echo "    cd $PROJECT_DIR"
echo "    npm run dev"
echo ""
echo "  Then open http://localhost:3000 in your browser."
echo "════════════════════════════════════════════════════════════"
`;

    return new NextResponse(script, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Setup script generation failed:', error);
    return new NextResponse(
      'Failed to generate setup script. Check server logs.',
      { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
    );
  }
}