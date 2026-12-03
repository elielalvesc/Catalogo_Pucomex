import {productionURL,readOfficialZip,type Database} from './attribute-base';

export const attemptSpacing=21*60_000; // <= 3 starts in any rolling hour across every Site instance.
export const claimSQL=`INSERT INTO attribute_refresh (id,next_attempt_at) VALUES ('production',?)
 ON CONFLICT(id) DO UPDATE SET next_attempt_at=excluded.next_attempt_at
 WHERE attribute_refresh.next_attempt_at <= ? RETURNING next_attempt_at`;

type Attempt={granted:boolean;next:number};
export type BaseStore={
  newerThan:(date:string)=>Promise<Uint8Array|null>;
  reserve:(now:number)=>Promise<Attempt>;
  postpone:(until:number)=>Promise<void>;
  save:(bytes:Uint8Array,date:string)=>Promise<void>;
};
export type Loaded={db:Database;live:boolean;retryAt?:number};
type Options={store:BaseStore;fallback:()=>Database;fallbackDate:string;request:typeof fetch;now:()=>number};

/** date is the current publishing day in Brasília, never the file download time. */
export function makeDailyLoader({store,fallback,fallbackDate,request,now}:Options){
  let latest:Loaded|undefined;
  const remember=(db:Database,live:boolean)=>{if(!latest||db.date>=latest.db.date) latest={db,live};};
  return async function load(date:string):Promise<Loaded>{
    if(!latest || latest.db.date<fallbackDate) remember(fallback(),false);
    if(latest!.db.date===date)return latest!;
    let retryAt:number|undefined;
    try{
      const saved=await store.newerThan(latest!.db.date);
      if(saved){
        const db=readOfficialZip(saved);
        if(db.date<=date)remember(db,false);
        if(latest!.db.date===date)return latest!;
      }
      const at=now();
      const slot=await store.reserve(at);
      retryAt=slot.next;
      if(slot.granted){
        const r=await request(productionURL,{headers:{Accept:'application/zip','User-Agent':'Catalogo-PUCOMEX/1.0 (consulta publica de atributos)'},signal:AbortSignal.timeout(35_000)});
        if(!r.ok){
          if(r.status===429 || r.status===422){
            const json=r.headers.get('content-type')?.includes('json') ? await r.json().catch(()=>null) as {mensagem?:unknown;message?:unknown}|null : null;
            const message=String(json?.mensagem??json?.message??'');
            if(r.status===429 || /limite|acessos permitidos/i.test(message)){
              const header=r.headers.get('Retry-After');
              const byHeader=header ? (/^\d+$/.test(header)?at+Number(header)*1000:Date.parse(header)) : NaN;
              const time=message.match(/ap[oó]s\s+[aà]s\s+(\d\d:\d\d:\d\d)/i)?.[1];
              let byMessage=time ? Date.parse(date+'T'+time+'-03:00')+1000 : NaN;
              if(byMessage<at)byMessage+=86_400_000;
              retryAt=Math.max(slot.next,Number.isFinite(byHeader)?byHeader:Number.isFinite(byMessage)?byMessage:at+61*60_000);
              await store.postpone(retryAt);
            }
          }
          throw new Error('HTTP '+r.status);
        }
        if(Number(r.headers.get('content-length'))>8_000_000)throw new Error('ZIP maior que o esperado.');
        const bytes=new Uint8Array(await r.arrayBuffer());
        const db=readOfficialZip(bytes);
        if(db.date>date)throw new Error('Data futura no arquivo oficial.');
        if(db.date>=latest!.db.date){
          remember(db,true);
          await store.save(bytes,db.date);
        }
      }
    }catch(e){console.warn('Atualização de atributos do Siscomex:',e instanceof Error?e.message:'indisponível');}
    return latest!.db.date===date?latest!:{...latest!,live:false,retryAt};
  };
}
