import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {getSchema} from '../lib/attributes-server';
import {readOfficialZip} from '../lib/attribute-base';
import {today} from '../lib/catalog';
import bundled from '../lib/data/production.json';

const attr={codigo:'ATT_1',nomeApresentacao:'TESTE',formaPreenchimento:'TEXTO',objetivos:[{codigo:7}]};
function archive(date:string){
 const data={versao:'1',detalhesAtributos:[attr,{...attr,codigo:'ATT_2',objetivos:[{codigo:3}]}],listaNcm:[{codigoNcm:'9506.29.00',listaAtributos:[{codigo:'ATT_1',modalidade:'Importação',obrigatorio:true},{codigo:'ATT_1',modalidade:'Exportação'},{codigo:'ATT_2',modalidade:'Importação'}]}]};
 return zipSync({['ATRIBUTOS_POR_NCM_'+date.replaceAll('-','_')+'.json']:strToU8(JSON.stringify(data))});
}
async function main(){
 const native=globalThis.fetch;
 try{
  assert.throws(()=>readOfficialZip(strToU8('<html>Falha</html>')),/ZIP/);
  const sample=archive(today());
  assert.equal(readOfficialZip(sample).ncms['95062900'].length,1);
  assert.throws(()=>readOfficialZip(archive('2026-02-31')),/Data/);
  let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response('offline',{status:503});};
  const fallback=await getSchema('95062900',true);assert.equal(fallback.date,bundled.date);assert.equal(fallback.live,false);
  await getSchema('95062900');assert.equal(calls,1);
  globalThis.fetch=async()=>{calls++;return new Response(sample as BodyInit)};
  const current=await getSchema('95062900',true); assert.equal(current.date,today());assert.equal(current.version,'1');assert.equal(current.attributes.length,1);assert.equal(current.attributes[0].obrigatorio,true);
  await getSchema('95062900');assert.equal(calls,2);
  globalThis.fetch=async()=>new Response(archive('2020-01-01') as BodyInit);
  const later=await getSchema('95062900',true);assert.equal(later.date,current.date);assert.equal(later.version,'1');
  await assert.rejects(()=>getSchema('invalid'),/8 dígitos/);
 }finally{globalThis.fetch=native;}
 console.log('Atualização validada: ZIP oficial, filtragem, contingência, cache e preservação da publicação mais recente.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
