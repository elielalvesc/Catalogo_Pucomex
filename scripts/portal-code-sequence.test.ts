import assert from 'node:assert/strict';
import {planPortalCodes, type SequenceMode} from '../lib/portal-code-sequence';
import {manufacturerLinks} from '../lib/manufacturers';
import {emptyProduct, type Batch} from '../lib/batch';

const plan = (codes:string[], ref:string, mode:SequenceMode='previous') =>
  planPortalCodes(codes.map(portalProductCode=>({portalProductCode})), ref, mode);
const expected = [{index:0,code:'780'}, {index:1,code:'781'}, {index:2,code:'782'}];
assert.deepEqual(plan(['','',''],'779').entries,expected);
assert.deepEqual(plan(['','',''],'780','first').entries,expected);
assert.deepEqual(plan(['780','','00782',''],'780').entries,[{index:1,code:'781'},{index:3,code:'783'}]);
assert.match(plan(['','00780'],'779').error!,/já está no item 2/);
assert.match(plan(['','900',''],'779').error!,/já tem o código 900/);
assert.match(plan(['780'],'780').error!,/Todos/);
for(const ref of ['0','-2','1.5','1e2','','10000000000','abc']) assert.ok(plan([''],ref).error);
assert.ok(plan([''],'9999999999').error);
assert.equal(plan([''],'9999999999','first').entries?.[0].code,'9999999999');
assert.ok(plan(['',''],'9999999999','first').error);
const lot: Batch={id:'sample',ncm:'95069100',company:'12345678',template:emptyProduct,
  items:Array.from({length:100},(_,index)=>({...emptyProduct,id:String(index),manufacturer:{code:'OPE_48',country:'IT'}}))};
const entries=planPortalCodes(lot.items,'779','previous').entries!;
assert.equal(entries.length,100);
const links=manufacturerLinks({...lot,items:lot.items.map((item,i)=>({...item,portalProductCode:entries[i].code}))});
assert.equal(links[0].codigoProduto,780);
assert.equal(links[99].codigoProduto,879);
assert.equal(links[99].codigoOperadorEstrangeiro,'OPE_48');
console.log('Sequência de códigos: referências, preservação, conflitos, limites e vínculos de 100 itens verificados.');
