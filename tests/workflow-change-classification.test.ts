import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
const start = workflow.indexOf('      - name: Record SHA and classify changes');
const end = workflow.indexOf('      - name: Locked dependency installation', start);
if (start < 0 || end < start) throw new Error('Blok klasifikasi workflow tidak ditemukan.');
const block = workflow.slice(start, end);
const run = block.indexOf('        run: |\n');
if (run < 0) throw new Error('Shell klasifikasi workflow tidak ditemukan.');
const script = block
  .slice(run + '        run: |\n'.length)
  .split('\n')
  .map((line) => line.replace(/^ {10}/, ''))
  .join('\n');

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function classify(before: Record<string, string>, after: Record<string, string>, event = 'push') {
  const root = mkdtempSync(join(tmpdir(), 'workflow-changes-'));
  directories.push(root);
  const repository = join(root, 'repository');
  const temporary = join(root, 'runner');
  mkdirSync(repository);
  mkdirSync(temporary);
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: repository,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  git('init');
  const write = (files: Record<string, string>) => {
    for (const [path, content] of Object.entries(files)) {
      const file = join(repository, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    git('add', '--all');
    return git('write-tree');
  };
  const base = write(before);
  for (const path of Object.keys(before)) rmSync(join(repository, path));
  const candidate = write(after);
  // Gunakan tree Git asli tanpa membuat commit atau mengubah konfigurasi Git.
  const treeHead = `git() {
    local args=()
    local arg
    for arg in "$@"; do
      if [[ "$arg" == HEAD ]]; then arg="$AFTER_TREE"; fi
      args+=("$arg")
    done
    command git "\${args[@]}"
  }
`;
  const output = join(temporary, 'outputs');
  execFileSync('bash', ['-c', treeHead + script], {
    cwd: repository,
    env: {
      ...process.env,
      EVENT_NAME: event,
      EVENT_BEFORE: base,
      PR_BASE_SHA: base,
      AFTER_TREE: candidate,
      RUNNER_TEMP: temporary,
      GITHUB_OUTPUT: output,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return {
    checks: Object.fromEntries(
      readFileSync(output, 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split('=')),
    ),
  };
}

describe('Light CI memilih pemeriksaan dari kedua sisi perubahan', () => {
  it.each(['push', 'pull_request'])(
    'mengabaikan addition/deletion external pada %s tanpa memilih check sistem',
    (event) => {
      const external = {
        'external/plugins/independent/source.ts': 'export const value = 1;\n',
        'external/plugins/independent/source.js': 'const value = 1;\n',
        'external/plugins/independent/plugin.json': '{}\n',
        'external/masterprompt/with spaces.md': 'Independent\n',
      };
      for (const result of [classify({}, external, event), classify(external, {}, event)]) {
        expect(Object.values(result.checks)).toEqual(Array(5).fill('false'));
      }
    },
  );

  it('whitespace external tidak memblokir check MCP pada perubahan campuran', () => {
    const result = classify({}, {
      'external/plugins/independent/source.ts': 'independent   \n',
      'supabase/functions/mcp/handler.ts': 'export const value = 1;\n',
    });
    expect(result.checks).toEqual({
      need_check: 'true', mcp_changed: 'true', probe_changed: 'false',
      package_changed: 'false', backend_review: 'true',
    });
  });

  it('tetap menolak whitespace sistem saat external ikut berubah', () => {
    expect(() => classify({}, {
      'external/plugins/independent/source.ts': 'independent   \n',
      'scripts/changed.ts': 'export const value = 1;   \n',
    })).toThrow();
  });

  it.each(['supabase/functions/mcp/handler.ts', 'plugin/skills/example.md'])(
    'pemindahan dua arah antara external dan %s tetap memilih check sistem',
    (systemPath) => {
      const content = 'Moved unchanged\n';
      const externalPath = 'external/plugins/independent/moved.md';
      for (const result of [
        classify({ [systemPath]: content }, { [externalPath]: content }),
        classify({ [externalPath]: content }, { [systemPath]: content }),
      ]) {
        expect(result.checks[systemPath.startsWith('plugin/')
          ? 'package_changed' : 'mcp_changed']).toBe('true');
      }
    },
  );

  it('tidak mengabaikan folder bernama external di dalam source sistem', () => {
    const result = classify({}, { 'scripts/external/helper.ts': 'export const value = 1;\n' });
    expect(result.checks.need_check).toBe('true');
  });

  it('mengaktifkan project check untuk deletion TypeScript', () => {
    const result = classify({ 'scripts/old.ts': 'export const value = 1;\n' }, {});
    expect(result.checks.need_check).toBe('true');
  });

  it('tetap memilih check TypeScript saat isi identik dipindah ke Markdown', () => {
    const content = 'export const value = 1;\n';
    const result = classify({ 'scripts/old.ts': content }, { 'docs/reference.md': content });
    expect(result.checks.need_check).toBe('true');
  });

  it('mengaktifkan MCP check dari file handler yang dihapus', () => {
    const result = classify({ 'supabase/functions/mcp/old.ts': 'export const value = 1;\n' }, {});
    expect(result.checks.mcp_changed).toBe('true');
  });

  it('tetap memilih package check ketika file plugin dipindah keluar paket', () => {
    const result = classify({ 'plugin/old.md': 'Fixture\n' }, { 'docs/reference.md': 'Fixture\n' });
    expect(result.checks.package_changed).toBe('true');
  });

  it('mempertahankan path dengan spasi dalam klasifikasi source', () => {
    const result = classify({}, { 'tests/with spaces.test.ts': 'export const value = 1;\n' });
    expect(result.checks.need_check).toBe('true');
  });

  it('menolak whitespace rusak pada path dengan spasi', () => {
    expect(() =>
      classify({}, { 'tests/with spaces.test.ts': 'export const value = 1;   \n' }),
    ).toThrow();
  });

  it('perubahan workflow memilih source, MCP, probe, dan package', () => {
    const result = classify({}, { '.github/workflows/ci.yml': 'name: CI\n' });
    for (const key of ['need_check', 'mcp_changed', 'probe_changed', 'package_changed']) {
      expect(result.checks[key]).toBe('true');
    }
  });

  it.each(['plans/tool-inventory.md', 'plans/trivia-content-dna.md'])(
    'memilih project/package checks untuk kontrak %s',
    (path) => {
      const result = classify({}, { [path]: 'Fixture\n' });
      expect(result.checks.need_check).toBe('true');
      expect(result.checks.package_changed).toBe('true');
    },
  );

  it.each(['supabase/functions/deno.lock', 'supabase/config.toml', '.deno-version'])(
    'memilih MCP/probe dan review backend untuk dependency %s',
    (path) => {
      const result = classify({}, { [path]: 'Fixture\n' });
      expect(result.checks.need_check).toBe('true');
      expect(result.checks.mcp_changed).toBe('true');
      expect(result.checks.probe_changed).toBe('true');
      expect(result.checks.backend_review).toBe('true');
    },
  );

  it('perubahan package dependency memilih source, MCP, probe, dan package', () => {
    const result = classify({}, { 'pnpm-lock.yaml': 'lockfileVersion: 9.0\n' });
    for (const key of ['need_check', 'mcp_changed', 'probe_changed', 'package_changed']) {
      expect(result.checks[key]).toBe('true');
    }
  });

  it.each(['scripts/trivia-v2-catalog.sql', 'scripts/trivia-v2-catalog-pin.json'])(
    'memilih source dan review backend untuk input audit %s',
    (path) => {
      const result = classify({}, { [path]: 'Fixture\n' });
      expect(result.checks.need_check).toBe('true');
      expect(result.checks.backend_review).toBe('true');
    },
  );

  it('memilih root checks untuk fixture yang dipindah keluar lokasi lama', () => {
    const result = classify(
      { 'supabase/tests/fixtures/old.json': '{}\n' },
      { 'archive/fixture.json': '{}\n' },
    );
    expect(result.checks.need_check).toBe('true');
  });

  it('menggunakan base SHA event pull_request', () => {
    const result = classify({ 'scripts/old.ts': 'Fixture\n' }, {}, 'pull_request');
    expect(result.checks.need_check).toBe('true');
  });

  it('manual dispatch memilih semua pemeriksaan ringan meski diff kosong', () => {
    const result = classify({}, {}, 'workflow_dispatch');
    for (const key of ['need_check', 'mcp_changed', 'probe_changed', 'package_changed']) {
      expect(result.checks[key]).toBe('true');
    }
    expect(result.checks.backend_review).toBe('true');
  });

  it('tetap menjalankan frontend regressions saat konfigurasi hosting diubah', () => {
    const result = classify({}, { 'auth-frontend/vercel.json': '{}\n' });
    expect(result.checks.need_check).toBe('true');
  });

  it.each(['reference-patterns.md', 'writing-playbook.md'])(
    'memilih paket saat referensi runtime %s ditambahkan atau dihapus',
    (name) => {
      const path = 'plugin/skills/content-producer/references/niches/trivia/' + name;
      for (const result of [
        classify({}, { [path]: 'Fixture\n' }),
        classify({ [path]: 'Fixture\n' }, {}),
      ]) {
        expect(result.checks.package_changed).toBe('true');
        expect(result.checks.mcp_changed).toBe('false');
        expect(result.checks.backend_review).toBe('false');
      }
    },
  );

  it('memilih source checks dari companion sumber tanpa membundel corpus QA', () => {
    const path = 'docs/editorial/reference-example-sources.md';
    for (const result of [
      classify({}, { [path]: 'Fixture\n' }),
      classify({ [path]: 'Fixture\n' }, {}),
    ]) {
      expect(result.checks.need_check).toBe('true');
      expect(result.checks.package_changed).toBe('false');
      expect(result.checks.mcp_changed).toBe('false');
    }
    const runtime = classify({}, { 'scripts/plugin-package.ts': 'Fixture\n' });
    expect(runtime.checks.need_check).toBe('true');
    expect(runtime.checks.package_changed).toBe('true');
  });
});

it.each([
  'scripts/mcp-catalog-inventory.ts',
  'scripts/mcp-keys.ts',
  'scripts/mcp-key-fixture.ts',
  'scripts/phase-6-1-http-smoke.ts',
  'scripts/inspector-input.mjs',
  'tests/fixtures/trivia-editorial-v2.json',
  'tests/fixtures/tool-errors-v2.ts',
])('keeps MCP and backend review selected when its shared input is deleted or renamed: %s', (path) => {
  for (const result of [
    classify({ [path]: 'fixture dependency' }, {}),
    classify({ [path]: 'fixture dependency' }, { 'old.txt': 'fixture dependency' }),
  ]) {
    expect(result.checks.need_check).toBe('true');
    expect(result.checks.mcp_changed).toBe('true');
    expect(result.checks.backend_review).toBe('true');
  }
});
