const fs = require('fs')
const path = require('path')
const { PGlite } = require('@electric-sql/pglite')
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm')

async function main() {
  const db = new PGlite({ extensions: { pg_trgm } })
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key,email text,aud text,role text,phone text,
        raw_user_meta_data jsonb default '{}',created_at timestamptz,updated_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth,storage,public to anon,authenticated,service_role;
      grant execute on function auth.uid() to anon,authenticated,service_role;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
      alter table storage.objects enable row level security;
      create function storage.foldername(name text) returns text[] language sql immutable as
        $$ select (string_to_array(name,'/'))[1:greatest(cardinality(string_to_array(name,'/'))-1,0)] $$;
      grant execute on function storage.foldername(text) to anon,authenticated;
      grant select,insert,update,delete on storage.objects to anon,authenticated;
    `)
    const directory = path.resolve('supabase/migrations')
    for (const file of fs.readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
      console.log(`Applying ${file}`)
      await db.exec(fs.readFileSync(path.join(directory,file),'utf8'))
    }
    console.log('Running wholesale resale tests')
    await db.exec(fs.readFileSync('supabase/tests/wholesale_reselling.sql','utf8'))
    const stageD = fs.readFileSync('supabase/tests/stage_d_connected_catalog.sql','utf8')
    const policyChecks = stageD.indexOf('set local role authenticated;')
    await db.exec(stageD.slice(0,policyChecks))
    console.log('Running Stage D visibility tests')
    await db.exec(stageD.slice(policyChecks))
    console.log('Wholesale and resale flow passed')
  } finally { await db.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
