import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {zipSync,strToU8} from 'fflate';
import {readOfficialZip} from '../lib/attribute-base';
import {attemptSpacing,claimSQL,makeDailyLoader,type BaseStore} from '../lib/attribute-refresh';

const attr={codigo:'ATT_1',nomeApresentacao:'TESTE',formaPreenchimento:'TEXTO',objetivos:[{codigo:7}]};
function archive(date:string){
 const data={versao:'1',detalhesAtributos:[attr,{...attr,codigo:'ATT_2',objetivos:[{codigo:3}]}],listaNcm:[{codigoNcm:'9506.29.00',listaAtributos:[{codigo:'ATT_1',modalidade:'Importação',obrigatorio:true},{codigo:'ATT_1',modalidade:'Exportação'},{codigo:'ATT_2',modalidade:'Importação'}]}]};
 return zipSync({['ATRIBUTOS_POR_NCM_'+date.replaceAll('-','_')+'.json']:strToU8(JSON.stringify(data))});
}
async function main(){
 assert.throws(()=>readOfficialZip(strToU8('<html>Falha</html>')),/ZIP/);
 assert.throws(()=>readOfficialZip(archive('2026-02-31')),/Data/);
 const day='2026-12-03',tomorrow='2026-12-04',following='2026-12-05';
 const fallback=()=>readOfficialZip(archive(day));const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync('drizzle/0002_attribute_refresh_quota.sql','utf8'));
 let saved:{date:string;bytes:Uint8Array}|undefined, calls=0,clock=Date.parse(day+'T12:00:00-03:00');
 const store:BaseStore={async newerThan(date){return saved && saved.date>date?saved.bytes:null;},
   async reserve(now){const next=now+attemptSpacing;const got=sql.prepare(claimSQL).get(next,now);
     const row=sql.prepare('SELECT next_attempt_at FROM attribute_refresh').get()!;
     return {granted:!!got,next:Number(row.next_attempt_at)};},
   async postpone(until){sql.prepare('UPDATE attribute_refresh SET next_attempt_at=MAX(next_attempt_at,?)').run(until);},
   async save(bytes,date){saved={bytes,date};}};
 let respond=()=>new Response(archive(tomorrow) as BodyInit);
 const worker=()=>makeDailyLoader({store,request:async()=>{calls++;return respond();},now:()=>clock,fallbackDate:day,fallback});
 const first=worker();assert.equal((await first(day)).db.date,day);assert.equal(calls,0);
 clock+=24*3600_000;
 await Promise.all([first(tomorrow),worker()(tomorrow),worker()(tomorrow)]);
 assert.equal(calls,1);assert.equal(saved?.date,tomorrow);
 for(let i=0;i<10;i++)assert.equal((await worker()(tomorrow)).db.ncms['95062900'].length,1);
 assert.equal(calls,1);
 clock+=24*3600_000;
 respond=()=>Response.json({mensagem:'Limite de 3 acessos permitidos. Disponível após as 15:00:00.'},{status:422});
 const stale=await worker()(following);assert.equal(stale.db.date,tomorrow);assert.equal(stale.live,false);assert.equal(calls,2);
 assert.equal(stale.retryAt,Date.parse(following+'T15:00:01-03:00'));
 clock+=70*60_000;await worker()(following);assert.equal(calls,2);
 clock=stale.retryAt!;respond=()=>new Response(archive(following) as BodyInit);
 assert.equal((await worker()(following)).db.date,following);assert.equal(calls,3);
 sql.close();console.log('Quota validada: publicação do dia sem download, uma reserva para consultas concorrentes, reuso por novas instâncias, limite 422 e recuperação após o horário permitido.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
