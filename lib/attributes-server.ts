import {gunzipSync,strFromU8} from 'fflate';
import bundled from './data/production.json';
import {type Database} from './attribute-base';
import {makeDailyLoader} from './attribute-refresh';
import {baseStore} from './attribute-store';
import {type Attribute,type Schema,inForce,today} from './catalog';

const load=makeDailyLoader({store:baseStore,request:fetch,now:Date.now,fallbackDate:bundled.date,fallback:()=>{
  const bytes=Uint8Array.from(atob(bundled.gzipBase64),c=>c.charCodeAt(0));
  return JSON.parse(strFromU8(gunzipSync(bytes))) as Database;
}});
export async function getSchema(ncm:string):Promise<Schema>{
  if(!/^\d{8}$/.test(ncm)) throw new Error('NCM deve conter 8 dígitos.');
  const date=today();
  const {db,live,retryAt}=await load(date);
  if(!Object.hasOwn(db.ncms,ncm))throw new Error(db.date===date?'NCM não encontrada na base oficial de atributos. Confira o código.':`NCM não encontrada na cópia de ${db.date}. Atualize a base antes de conferir o código.`);
  const attributes=db.ncms[ncm].filter(a=>inForce(a,date)).map(a=>({...db.attrs[a.codigo!],...a}) as Attribute);
  const readable=db.date.split('-').reverse().join('/');
  const when=retryAt?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(retryAt+59_999):'';
  const warning=db.date!==date ? `Base disponível: ${readable}. Você pode salvar o rascunho. ${when?'Tente atualizar a partir de '+when+' (Brasília).':'Atualize os atributos antes de gerar o JSON.'}` : undefined;
  return {ncm,attributes,date:db.date,version:db.versao,live,...(warning?{warning}:{})};
}
