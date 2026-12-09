/**
 * Deployment workflow regression guards.
 *
 * Auto-merged PRs are merged with GITHUB_TOKEN, which emits no push event, so
 * the push-gated deploy workflow never runs. The merge gate must dispatch the
 * deploy workflow explicitly, and the deploy workflow must accept that SHA and
 * only deploy commits contained in main. These assertions are cheap tripwires
 * against silently removing that wiring again.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function workflow(name: string): string {
  return readFileSync(resolve(process.cwd(), '.github/workflows', name), 'utf8');
}

describe('deployment workflows', () => {
  const mergeGate = workflow('merge-gate.yml');
  const deploy = workflow('deploy-hostinger.yml');

  it('lets the merge gate dispatch the deploy workflow', () => {
    expect(mergeGate).toMatch(/actions:\s*write/);
    expect(mergeGate).toContain('gh workflow run deploy-hostinger.yml');
    expect(mergeGate).toContain('-f sha="$merge_sha"');
  });

  it('accepts that SHA and restricts deploys to main history', () => {
    expect(deploy).toMatch(/workflow_dispatch:/);
    expect(deploy).toMatch(/sha:\s*\n\s+description:/);
    expect(deploy).toContain('github.event.inputs.sha');
    expect(deploy).toContain('compare/main...$INPUT_SHA');
    expect(deploy).toContain("github.event_name == 'workflow_dispatch'");
  });

  it('stays gated on a successful push CI run or a main dispatch', () => {
    expect(deploy).toContain("github.event.workflow_run.event == 'push'");
    expect(deploy).toContain("github.ref == 'refs/heads/main'");
  });

  it('fails loudly when VPS deployment is not configured', () => {
    expect(deploy).toContain('Require VPS deploy configuration');
    expect(deploy).toContain("env.VPS_HOST == '' || env.VPS_APP_DIR == ''");
    expect(deploy).toContain('exit 1');
  });
});
