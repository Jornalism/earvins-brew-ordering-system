// Reproducible LOCAL QR copies. Identifiers are read from DB, never generated here.
import {mkdir,writeFile} from 'node:fs/promises';
import QRCode from 'qrcode';
import {ROOT,guardLocal,adminSql,assert} from './local-guest-db-tools.mjs';
await guardLocal();const port=Number(process.argv[2]||3002);assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Invalid port');
const rows=JSON.parse(await adminSql('select jsonb_agg(jsonb_build_object(\'number\',table_number,\'qr\',qr_identifier)order by table_number)from public.cafe_tables where table_number between 1 and 8;'));
assert(rows.length===8&&new Set(rows.map(r=>r.qr)).size===8,'Eight unique QR identifiers required');
const dir=new URL('generated-assets/menu-review/local-table-qr/',ROOT);await mkdir(dir,{recursive:true});
const links=[];for(const row of rows){const url=`http://127.0.0.1:${port}/menu?qr=${row.qr}`;links.push({table:row.number,url});await writeFile(new URL(`table-${row.number}.svg`,dir),await QRCode.toString(url,{type:'svg',errorCorrectionLevel:'M',margin:4}));}
await writeFile(new URL('links.json',dir),JSON.stringify(links,null,2)+'\n');
console.log('PASS eight LOCAL QR SVGs and links exported under ignored generated-assets/menu-review/local-table-qr; localhost links work on this computer only, not production');
