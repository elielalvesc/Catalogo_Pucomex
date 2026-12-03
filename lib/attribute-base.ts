import { strFromU8, unzipSync } from 'fflate';
import type { Attribute } from './catalog';

export const productionURL = 'https://portalunico.siscomex.gov.br/cadatributos/api/atributo-ncm/download/json?perfil=PUBLICO';
export type Database = {versao:string;date:string;attrs:Record<string,Attribute>;ncms:Record<string,Partial<Attribute>[]>};

export function readOfficialZip(bytes:Uint8Array):Database {
  if (bytes.length > 8_000_000 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('Resposta não é o ZIP oficial esperado.');
  const pattern = /^ATRIBUTOS_POR_NCM_(\d{4})_(\d{2})_(\d{2})\.json$/i;
  const files = unzipSync(bytes, {filter:entry => pattern.test(entry.name) && entry.originalSize > 0 && entry.originalSize <= 40_000_000});
  const names = Object.keys(files);
  if (names.length !== 1) throw new Error('Arquivo de atributos não reconhecido.');
  const date = names[0].match(pattern)!.slice(1).join('-');
  if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) throw new Error('Data de publicação inválida.');
  const d = JSON.parse(strFromU8(files[names[0]]));
  if (!d.versao || !Array.isArray(d.listaNcm) || !d.listaNcm.length || !Array.isArray(d.detalhesAtributos) || !d.detalhesAtributos.length) throw new Error('Estrutura oficial não reconhecida.');
  const attrs:Database['attrs'] = {}, ncms:Database['ncms'] = {};
  for (const a of d.detalhesAtributos) if (a.objetivos?.some((o:{codigo:number}) => o.codigo === 7)) attrs[a.codigo] = a;
  if (!Object.keys(attrs).length) throw new Error('A base não contém atributos de produto.');
  for (const n of d.listaNcm) {
    const code = String(n.codigoNcm).replace(/\./g,'');
    if (!/^\d{8}$/.test(code) || !Array.isArray(n.listaAtributos)) throw new Error('Relação de NCM inválida.');
    ncms[code] = n.listaAtributos.filter((a:{codigo:string;modalidade:string}) => Object.hasOwn(attrs,a.codigo) && a.modalidade === 'Importação');
  }
  return {versao:String(d.versao),date,attrs,ncms};
}
