import {gunzipSync,strFromU8} from 'fflate';
import bundled from './data/production.json';
import {productionURL,readOfficialZip,type Database} from './attribute-base';
import {type Attribute,type Schema,inForce,today} from './catalog';

type Loaded={db:Database;live:boolean};
let memory:Loaded|undefined;
let retryAt=0;
const cooldown=60_000;
const cacheKey='https://catalogo-pucomex.win-trading-1351.chatgpt.site/_cache/attributes-v1/';

function remember(entry:Loaded) {
  if(!memory || entry.db.date>=memory.db.date) memory=entry;
}
function backup():Loaded {
  if(!memory || memory.db.date<bundled.date){
    const bytes=Uint8Array.from(atob(bundled.gzipBase64),c=>c.charCodeAt(0));
    remember({db:JSON.parse(strFromU8(gunzipSync(bytes))) as Database,live:false});
  }
  return memory!;
}
async function loadDay(refresh:boolean,date:string):Promise<Loaded> {
  if(!refresh && memory?.db.date===date) return memory;
  const edge=typeof caches==='undefined'?undefined:(caches as unknown as {default?:Cache}).default;
  async function readEdge(){
    try{
      const resp=await edge?.match(cacheKey+date);
      if(resp){
        const db=readOfficialZip(new Uint8Array(await resp.arrayBuffer()));
        if(db.date===date){remember({db,live:false});return true;}
      }
    }catch{ /* An unavailable cache must not block the official source. */ }
    return false;
  }
  if(!refresh && Date.now()<retryAt) return backup();
  if(!refresh && await readEdge()) return memory!;
  try{
    const response=await fetch(productionURL,{headers:{Accept:'application/zip, application/octet-stream, */*','User-Agent':'Catalogo-PUCOMEX/1.0 (consulta publica de atributos)'},redirect:'follow',signal:AbortSignal.timeout(35_000)});
    if(!response.ok) {
      const json=response.headers.get('content-type')?.includes('json') ? await response.json().catch(()=>null) as {message?:unknown;mensagem?:unknown;code?:unknown}|null : null;
      const info=json?.mensagem ?? json?.message ?? json?.code;
      throw new Error('HTTP '+response.status+(typeof info==='string'?': '+info.replace(/[\r\n]+/g,' ').slice(0,180):''));
    }
    if(Number(response.headers.get('content-length'))>8_000_000) throw new Error('ZIP acima do tamanho esperado.');
    const bytes=new Uint8Array(await response.arrayBuffer());
    const db=readOfficialZip(bytes);
    if(db.date>date) throw new Error('Data futura no arquivo oficial.');
    remember({db,live:true});
    if(db.date!==date) throw new Error('Última publicação retornada: '+db.date);
    retryAt=0;
    try{await edge?.put(cacheKey+db.date,new Response(bytes,{headers:{'Content-Type':'application/zip','Cache-Control':'public,max-age=86400'}}));}
    catch{ /* The verified in-memory copy remains usable. */ }
    return memory!;
  }catch(e){
    retryAt=Date.now()+cooldown;
    console.warn('Atualização de atributos do Siscomex:',e instanceof Error?e.message:'falha no download');
    if(memory?.db.date!==date && refresh) await readEdge();
    return {...backup(),live:false};
  }
}
export async function getSchema(ncm:string,refresh=false):Promise<Schema>{
  if(!/^\d{8}$/.test(ncm)) throw new Error('NCM deve conter 8 dígitos.');
  const date=today();
  const {db,live}=await loadDay(refresh,date);
  if(!Object.hasOwn(db.ncms,ncm))throw new Error(db.date===date?'NCM não encontrada na base oficial de atributos. Confira o código.':`NCM não encontrada na cópia de ${db.date}. Atualize a base antes de conferir o código.`);
  const attributes=db.ncms[ncm].filter(a=>inForce(a,date)).map(a=>({...db.attrs[a.codigo!],...a}) as Attribute);
  const readable=db.date.split('-').reverse().join('/');
  const warning=db.date!==date ? `A última base disponível é de ${readable}. Você pode continuar preenchendo e salvar o rascunho. Atualize os atributos antes de gerar o JSON.` : undefined;
  return {ncm,attributes,date:db.date,version:db.versao,live,...(warning?{warning}:{})};
}
