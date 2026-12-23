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
 const cleanup='20261223000000_remove_wholesale_warehouse.sql';
 const migrations=fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
 const cleanupIndex=migrations.indexOf(cleanup);
 for(const file of migrations.slice(0,cleanupIndex)){
  try{await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));console.log('PASS',file)}
  catch(e){console.error('FAIL',file,e.message,e.code,e.detail||'');process.exitCode=1;await db.close();return}
 }
 const retirement=require('./retirement.cjs');
 try{await retirement.setup(db);await db.exec(fs.readFileSync(path.join(dir,cleanup),'utf8'));await retirement.verify(db);console.log('PASS wholesale/warehouse cleanup')}
 catch(e){console.error('FAIL wholesale/warehouse cleanup',e.message,e.code);process.exitCode=1;await db.close();return}
 try{await db.exec(fs.readFileSync(path.join(dir,cleanup),'utf8'));console.log('PASS cleanup migration repeat')}
 catch(e){console.error('FAIL cleanup migration repeat',e.message,e.code);process.exitCode=1;await db.close();return}
 for(const file of migrations.slice(cleanupIndex+1)){
  try{await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));console.log('PASS',file)}
  catch(e){console.error('FAIL',file,e.message,e.code,e.detail||'');process.exitCode=1;await db.close();return}
 }
 const communityMigration='20261224010000_shop_reviews.sql';
 if(migrations.includes(communityMigration)){
  try{await db.exec(fs.readFileSync(path.join(dir,communityMigration),'utf8'));console.log('PASS shop reviews migration repeat')}
  catch(e){console.error('FAIL shop reviews migration repeat',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync('supabase/seed.sql')){
  try{await db.exec(fs.readFileSync('supabase/seed.sql','utf8'));await db.exec(fs.readFileSync('supabase/seed.sql','utf8'));console.log('PASS seed and repeat')}
  catch(e){console.error('FAIL seed',e.message,e.code,e.detail||'');process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync(path.join(__dirname,'storefront.cjs'))){
  try{await require('./storefront.cjs')(db);console.log('PASS storefront data projection')}
  catch(e){console.error('FAIL storefront data projection',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync(path.join(__dirname,'privacy.cjs'))){
  try{await require('./privacy.cjs')(db);console.log('PASS public contact-text privacy')}
  catch(e){console.error('FAIL public contact-text privacy',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync(path.join(__dirname,'seller-products.cjs'))){
  try{await require('./seller-products.cjs')(db);console.log('PASS seller product controls and catalog paging')}
  catch(e){console.error('FAIL seller product controls and catalog paging',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync(path.join(__dirname,'shop-community.cjs'))){
  try{await require('./shop-community.cjs')(db);console.log('PASS shop reviews, follows and owner privacy')}
  catch(e){console.error('FAIL shop reviews, follows and owner privacy',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync('supabase/tests/rls_checks.sql')){
  try{await db.exec(fs.readFileSync('supabase/tests/rls_checks.sql','utf8'));console.log('PASS SQL RLS checks')}
  catch(e){console.error('FAIL SQL RLS checks',e.message,e.code);process.exitCode=1;await db.close();return}
 }
 if(fs.existsSync(path.join(__dirname,'security.cjs'))) await require('./security.cjs')(db);
 await db.close();
})().catch(e=>{console.error(e.message);process.exitCode=1});
