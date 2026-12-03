import {env} from 'cloudflare:workers';
import {attemptSpacing,claimSQL,type BaseStore} from './attribute-refresh';

const objectKey='siscomex/atributos/producao.zip';
export const baseStore:BaseStore={
 async newerThan(date){
   if(!env.BUCKET)throw new Error('Armazenamento da base não configurado.');
   const head=await env.BUCKET.head(objectKey);
   if(!head || (head.customMetadata?.date || '')<=date) return null;
   const obj=await env.BUCKET.get(objectKey);
   return obj?new Uint8Array(await obj.arrayBuffer()):null;
 },
 async reserve(now){
   if(!env.DB)throw new Error('Controle de atualização indisponível.');
   const next=now+attemptSpacing;
   const got=await env.DB.prepare(claimSQL).bind(next,now).first();
   if(got)return {granted:true,next};
   const row=await env.DB.prepare("SELECT next_attempt_at FROM attribute_refresh WHERE id='production'").first<{next_attempt_at:number}>();
   return {granted:false,next:row?.next_attempt_at??next};
 },
 async postpone(until){
   if(!env.DB)throw new Error('Controle de atualização indisponível.');
   await env.DB.prepare("UPDATE attribute_refresh SET next_attempt_at=MAX(next_attempt_at,?) WHERE id='production'").bind(until).run();
 },
 async save(bytes,date){
   if(!env.BUCKET)throw new Error('Armazenamento da base não configurado.');
   await env.BUCKET.put(objectKey,bytes,{customMetadata:{date},httpMetadata:{contentType:'application/zip'}});
 }
};
