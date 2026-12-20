import { it, expect } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { administer } from '../scripts/mcp-keys.js';

const metadata = {
  public_id: randomUUID(),
  label: 'hermes',
  access_profile: 'read' as const,
  created_at: new Date(),
  expires_at: null,
  revoked_at: null,
  status: 'active',
};
it('displays a new secret once and sends only a digest to storage', async () => {
  const lines: string[] = [];
  let stored: Buffer | undefined;
  await administer(
    ['create', 'hermes', 'read'],
    true,
    async (r) => {
      if (r.type !== 'create') throw new Error();
      stored = r.digest;
      expect(r.expires).toBeNull();
      return [metadata];
    },
    (s) => lines.push(s),
  );
  expect(lines).toHaveLength(2);
  expect(lines[1]).toMatch(/^cp_[a-zA-Z0-9_-]{32}$/);
  expect(createHash('sha256').update(lines[1]).digest()).toEqual(stored);
  await administer(
    ['list'],
    false,
    async () => [{ ...metadata, key_digest: stored }],
    (s) => lines.push(s),
  );
  expect(lines[2]).toBe(lines[0]);
  expect(lines[2]).not.toMatch(/cp_|digest/);
});
it('fails before storage on ambiguous permission, unsafe output or invalid expiry', async () => {
  for (const args of [
    ['create', 'x'],
    ['create', 'x', 'admin'],
    ['create', 'x', 'read', '2000-01-01T00:00:00Z'],
    ['revoke', 'all'],
    ['create', 'cp_bad', 'read'],
  ]) {
    await expect(
      administer(
        args,
        true,
        async () => [],
        () => {},
      ),
    ).rejects.toThrow(/Gunakan/);
  }
  await expect(
    administer(
      ['rotate', metadata.public_id],
      false,
      async () => [],
      () => {},
    ),
  ).rejects.toThrow(/terminal/);
});
it('hides connection errors and never emits a key for failed rotation', async () => {
  const lines: string[] = [];
  for (const call of [
    async () => [],
    async () => {
      throw new Error('sensitive connection detail');
    },
  ]) {
    await expect(
      administer(['rotate', metadata.public_id], true, call, (s) => lines.push(s)),
    ).rejects.toThrow(/^Operasi gagal/);
  }
  expect(lines).toEqual([]);
});
