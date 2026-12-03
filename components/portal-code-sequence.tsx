'use client';
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import type {Product} from '@/lib/catalog';
import {planPortalCodes, type SequenceMode} from '@/lib/portal-code-sequence';

export function PortalCodeSequence({items, disabled, onApply}: {
  items: Product[];
  disabled: boolean;
  onApply: (reference: string, mode: SequenceMode) => void;
}) {
  const [reference, setReference] = useState('');
  const [mode, setMode] = useState<SequenceMode>('previous');
  const missing = items.filter(item => !item.portalProductCode?.trim()).length;
  const plan = reference ? planPortalCodes(items, reference, mode) : null;
  const entries = plan?.entries;
  const first = entries?.[0], last = entries?.[entries.length - 1];
  return <details className="portal-sequence">
    <summary>Preencher códigos em série</summary>
    {missing === 0 ? <p role="status">Todos os itens já têm código do Portal. Você pode editar os códigos na tabela.</p> : <>
      <p>Use quando o Portal atribuiu códigos consecutivos na ordem do lote. A sequência começa no primeiro item sem código e mantém os já preenchidos.</p>
      <fieldset disabled={disabled}>
        <legend>Qual número você tem?</legend>
        <label><input type="radio" name="portal-sequence-mode" checked={mode === 'previous'} onChange={()=>setMode('previous')}/> Último código utilizado</label>
        <label><input type="radio" name="portal-sequence-mode" checked={mode === 'first'} onChange={()=>setMode('first')}/> Primeiro código a preencher</label>
      </fieldset>
      <div className="portal-sequence-controls">
        <div><label htmlFor="portal-sequence-reference">Número de referência</label>
          <Input id="portal-sequence-reference" inputMode="numeric" autoComplete="off" value={reference}
            placeholder={mode === 'previous' ? 'Ex.: 779' : 'Ex.: 780'} disabled={disabled}
            aria-invalid={!!plan?.error} aria-describedby="portal-sequence-preview" onChange={e=>setReference(e.target.value.trim())}/>
        </div>
        <Button variant="outline" disabled={disabled || !entries?.length} onClick={()=>{onApply(reference,mode);setReference('');}}>Aplicar sequência</Button>
      </div>
      <p id="portal-sequence-preview" role="status" className={plan?.error ? 'sequence-error' : 'sequence-preview'}>
        {plan?.error || (first && last ? (entries.length === 1
          ? `Prévia: item ${first.index + 1} → ${first.code} (1 código).`
          : `Prévia: item ${first.index + 1} → ${first.code} · item ${last.index + 1} → ${last.code} (${entries.length} códigos a preencher).`)
          : mode === 'previous' ? 'O primeiro item sem código receberá o número seguinte ao informado.' : 'O primeiro item sem código receberá exatamente o número informado.')}
      </p>
    </>}
  </details>;
}
