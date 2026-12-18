// Upload the synthetic receipt to a LOCAL Supabase stack after loading seed.sql.
import { readFile } from 'node:fs/promises';
const url = new URL(process.env.SUPABASE_URL || 'http://127.0.0.1:54321');
if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) || url.protocol !== 'http:')
  throw new Error('This fixture uploader accepts local HTTP Supabase URLs only.');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!key) throw new Error('Set SUPABASE_SERVICE_ROLE_KEY to the LOCAL service-role key.');
const image = await readFile(new URL('../supabase/fixtures/seed-receipt.png',import.meta.url));
const path = '10000000-0000-4000-8000-000000000001/seed-receipt.png';
const response = await fetch(new URL('/storage/v1/object/receipts/'+path,url), {
  method:'POST', headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'image/png','x-upsert':'true'},body:image
});
if (!response.ok) throw new Error('Local receipt upload failed: HTTP '+response.status);
console.log('Local sample receipt uploaded.');
