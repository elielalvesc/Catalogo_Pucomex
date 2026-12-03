// Usage: node --import tsx scripts/update-attribute-backup.ts [official ZIP]
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {productionURL,readOfficialZip} from '../lib/attribute-base';
import {today} from '../lib/catalog';

async function main(){
  const bytes=process.argv[2] ? await readFile(process.argv[2]) : await (async()=>{
    const r=await fetch(productionURL,{signal:AbortSignal.timeout(60000)});
    if(!r.ok)throw new Error('Siscomex: HTTP '+r.status);
    return new Uint8Array(await r.arrayBuffer());
  })();
  const db=readOfficialZip(bytes);
  if(db.date!==today())throw new Error('A data do arquivo oficial não corresponde ao dia atual: '+db.date);
  const gzipBase64=gzipSync(JSON.stringify(db),{level:9}).toString('base64');
  await writeFile('lib/data/production.json',JSON.stringify({date:db.date,versao:db.versao,gzipBase64})+'\n');
  console.log(`Base oficial ${db.date}, versão ${db.versao}: ${Object.keys(db.ncms).length} NCMs.`);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
