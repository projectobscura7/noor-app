/**
 * Self-hosted configuration tripwires.
 *
 * - Caddy must not override API Cache-Control headers: a blanket 7-day cache
 *   used to pin surah JSON and matched a nonexistent everyayah path.
 * - Deploys must keep runtime uploads in a durable directory and symlink them
 *   into each release; otherwise every deploy silently drops admin uploads.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const caddy = readFileSync(resolve(root, 'Caddyfile'), 'utf8');
const deploy = readFileSync(resolve(root, 'scripts/deploy-hostinger.sh'), 'utf8');

describe('Caddy caching', () => {
  it('leaves API cache headers to the routes', () => {
    expect(caddy).not.toContain('@audio_api');
    expect(caddy).not.toContain('/api/quran/surah/*');
    expect(caddy).not.toContain('max-age=604800');
  });

  it('still sets the static/service-worker policies', () => {
    expect(caddy).toContain('/_next/static/*');
    expect(caddy).toContain('max-age=31536000, immutable');
    expect(caddy).toContain('@service_worker path /sw.js');
  });
});

describe('deploy upload persistence', () => {
  it('moves runtime data into durable directories and symlinks them', () => {
    expect(deploy).toContain('PERSIST_PUBLIC="$PERSIST_ROOT/public"');
    expect(deploy).toContain('PERSIST_DATA="$PERSIST_ROOT/data"');
    expect(deploy).toContain('UPLOAD_FOLDERS="uploads media images covers books"');
    expect(deploy).toContain('cp -a -n');
    expect(deploy).toContain('ln -s "$PERSIST_PUBLIC/$dir" "$NEW_STANDALONE/public/$dir"');
    expect(deploy).toContain('ln -s "$PERSIST_DATA" "$NEW_STANDALONE/.data"');
  });

  it('migrates data from a pre-change release before symlinking', () => {
    expect(deploy).toContain('[ ! -L "$APP_DIR/standalone/public/$dir" ]');
    expect(deploy).toContain('"$APP_DIR/standalone/public/$dir/."');
    expect(deploy).toContain('"$APP_DIR/standalone/.data/."');
  });

  it('gives the service user ownership of the persistent directory', () => {
    expect(deploy).toContain('"$APP_DIR/persistent"');
  });
});
