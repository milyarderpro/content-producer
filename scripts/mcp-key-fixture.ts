import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {localDatabaseContainerId,sql} from '../supabase/tests/database/helpers/plan-lifecycle.js';

// The container identity, network, volume and host binding are validated by the shared helper.
export function keyFixture(owner:string,other:string){
  const db=localDatabaseContainerId();
  const port=spawnSync('docker',['inspect','--format','{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}',db],{encoding:'utf8'}).stdout.trim();
  if(!/^\d{1,5}$/.test(port)||![owner,other].every(id=>/^[0-9a-f-]{36}$/.test(id)))throw Error('INVALID_FIXTURE_TARGET');
  const role='cp_fixture_'+randomUUID().replaceAll('-','');
  const secret=randomBytes(24).toString('hex');
  const key=()=> 'cp_'+randomBytes(24).toString('base64url');
  const digest=(k:string)=>createHash('sha256').update(k).digest('hex');
  const bearer=key(),foreign=key(),read=key();
  sql(`begin;
    set local log_statement='none';
    create role ${role} login password '${secret}' noinherit connection limit 4;
    grant cp_mcp_edge to ${role};
    insert into internal.mcp_api_keys(owner_user_id,label,key_digest,access_profile)
    values ('${owner}','owner',decode('${digest(bearer)}','hex'),'owner'),
    ('${owner}','reader',decode('${digest(read)}','hex'),'read'),
    ('${other}','foreign',decode('${digest(foreign)}','hex'),'owner');
    commit;`);
  return {bearer,foreign,read,port,url:`postgresql://${role}:${secret}@127.0.0.1:${port}/postgres`,
    leaked:(s:string)=>[bearer,foreign,read,secret,digest(bearer),digest(foreign),digest(read)].some(v=>s.includes(v)),
    cleanup:()=>sql(`select pg_terminate_backend(pid) from pg_stat_activity where usename='${role}'; drop role ${role};`)};
}
