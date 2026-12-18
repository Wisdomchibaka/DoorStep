const fs=require('fs'),path=require('path');
const {PGlite}=require('@electric-sql/pglite');
const {pg_trgm}=require('@electric-sql/pglite/contrib/pg_trgm');
(async()=>{
 const db=new PGlite({extensions:{pg_trgm}});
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
 `);
 const dir=path.resolve('supabase/migrations');
 for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()){
  try{await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));console.log('PASS',file)}
  catch(e){console.error('FAIL',file,e.message,e.code,e.detail||'');process.exitCode=1;await db.close();return}
 }
 for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()){
  try{await db.exec(fs.readFileSync(path.join(dir,file),'utf8'))}
  catch(e){console.error('FAIL migration repeat',file,e.message,e.code);process.exitCode=1;await db.close();return}
 }
 console.log('PASS migration repeat');
 if(fs.existsSync('supabase/seed.sql')){
  try{await db.exec(fs.readFileSync('supabase/seed.sql','utf8'));await db.exec(fs.readFileSync('supabase/seed.sql','utf8'));console.log('PASS seed and repeat')}
  catch(e){console.error('FAIL seed',e.message,e.code,e.detail||'');process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync('supabase/tests/rls_checks.sql')){
  try{await db.exec(fs.readFileSync('supabase/tests/rls_checks.sql','utf8'));console.log('PASS SQL RLS checks')}
  catch(e){console.error('FAIL SQL RLS checks',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync(path.join(__dirname,'security.cjs'))) await require('./security.cjs')(db);
 await db.close();
})().catch(e=>{console.error(e.message);process.exitCode=1});
