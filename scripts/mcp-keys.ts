import { createHash, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';

type Profile = 'owner' | 'read';
type Request =
  | { type: 'list' }
  | { type: 'revoke'; id: string }
  | { type: 'rotate'; id: string; digest: Buffer }
  | { type: 'create'; label: string; profile: Profile; expires: string | null; digest: Buffer };
type Metadata = {
  public_id: string;
  label: string;
  access_profile: Profile;
  created_at: Date;
  expires_at: Date | null;
  revoked_at: Date | null;
  status: string;
};
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const usage =
  'Gunakan list | create LABEL read|owner [YYYY-MM-DDTHH:mm:ssZ] | rotate ID | revoke ID';
const digest = (key: string) => createHash('sha256').update(key).digest();

export async function administer(
  args: string[],
  interactive: boolean,
  execute: (request: Request) => Promise<Metadata[]>,
  write: (line: string) => void,
) {
  const [type, value, profile, expires] = args;
  let key: string | undefined;
  let request: Request;
  if (type === 'list' && args.length === 1) request = { type };
  else if (type === 'revoke' && args.length === 2 && uuid.test(value))
    request = { type, id: value };
  else {
    if (!interactive) throw new Error('Penerbitan key memerlukan terminal interaktif.');
    key = 'cp_' + randomBytes(24).toString('base64url');
    if (type === 'rotate' && args.length === 2 && uuid.test(value))
      request = { type, id: value, digest: digest(key) };
    else if (
      type === 'create' &&
      [3, 4].includes(args.length) &&
      /^[a-z0-9][a-z0-9_.-]{0,47}$/i.test(value) &&
      !/^cp_/i.test(value) &&
      (profile === 'read' || profile === 'owner')
    ) {
      if (
        expires !== undefined &&
        (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(expires) ||
          !(Date.parse(expires) > Date.now()) ||
          new Date(expires).toISOString() !== expires.replace('Z', '.000Z'))
      )
        throw new Error(usage);
      request = { type, label: value, profile, expires: expires ?? null, digest: digest(key) };
    } else throw new Error(usage);
  }
  let rows: Metadata[];
  try {
    rows = await execute(request);
    if (type !== 'list' && rows.length !== 1) throw new Error();
  } catch {
    throw new Error('Operasi gagal. Periksa koneksi, owner, ID dan status melalui list.');
  }
  for (const {
    public_id,
    label,
    access_profile,
    created_at,
    expires_at,
    revoked_at,
    status,
  } of rows) {
    write(
      JSON.stringify({
        public_id,
        label,
        access_profile,
        created_at,
        expires_at,
        revoked_at,
        status,
      }),
    );
  }
  if (key) write(key);
}

export async function executeAdmin(
  url: string,
  owner: string,
  request: Request,
): Promise<Metadata[]> {
  if (!uuid.test(owner)) throw new Error('Owner tidak valid');
  const uri = new URL(url);
  if (!['postgres:', 'postgresql:'].includes(uri.protocol) || uri.search || uri.hash)
    throw new Error('URL tidak valid');
  const local = ['127.0.0.1', '[::1]'].includes(uri.hostname);
  const sql = postgres(url, {
    ssl: local ? false : 'verify-full',
    max: 1,
    prepare: false,
    connect_timeout: 5,
    onnotice: () => {},
  });
  try {
    return await sql.begin(async (tx) => {
      await tx`set local role cp_key_admin`;
      const fields = tx`public_id,label,access_profile,created_at,expires_at,revoked_at,
        case when revoked_at is not null then 'revoked' when expires_at<=statement_timestamp() then 'expired' else 'active' end as status`;
      if (request.type === 'list')
        return Array.from(
          await tx<
            Metadata[]
          >`select ${fields} from internal.mcp_api_keys where owner_user_id=${owner} order by created_at,public_id`,
        );
      if (request.type === 'revoke')
        return Array.from(
          await tx<
            Metadata[]
          >`update internal.mcp_api_keys set revoked_at=statement_timestamp() where public_id=${request.id} and owner_user_id=${owner} and revoked_at is null returning ${fields}`,
        );
      if (request.type === 'rotate')
        return Array.from(
          await tx<
            Metadata[]
          >`insert into internal.mcp_api_keys(owner_user_id,label,access_profile,expires_at,key_digest)
        select owner_user_id,label,access_profile,expires_at,${request.digest} from internal.mcp_api_keys where public_id=${request.id} and owner_user_id=${owner} and revoked_at is null and (expires_at is null or expires_at>statement_timestamp()) returning ${fields}`,
        );
      return Array.from(
        await tx<
          Metadata[]
        >`insert into internal.mcp_api_keys(owner_user_id,label,access_profile,expires_at,key_digest)
        values(${owner},${request.label},${request.profile},${request.expires},${request.digest}) returning ${fields}`,
      );
    });
  } finally {
    await sql.end({ timeout: 2 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  administer(
    process.argv.slice(2),
    Boolean(process.stdout.isTTY && process.stdin.isTTY),
    (request) =>
      executeAdmin(
        process.env.MCP_KEY_ADMIN_URL ?? '',
        process.env.MCP_OWNER_USER_ID ?? '',
        request,
      ),
    (line) => console.log(line),
  ).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
