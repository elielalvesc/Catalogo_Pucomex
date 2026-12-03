export type SequenceMode = 'first' | 'previous';
type Entry = {index: number; code: string};
type Plan = {entries: Entry[]; error?: never} | {error: string; entries?: never};

/** Plan before changing the draft. The first empty row is the sequence anchor. */
export function planPortalCodes(items: readonly {portalProductCode?: string}[], reference: string, mode: SequenceMode): Plan {
  const codes = items.map(item => item.portalProductCode?.trim() || '');
  const start = codes.indexOf('');
  if (start < 0) return {error: 'Todos os itens já têm código do Portal.'};
  if (!/^\d{1,10}$/.test(reference) || Number(reference) < 1) {
    return {error: 'Informe um número inteiro positivo com até 10 dígitos.'};
  }

  const first = Number(reference) + (mode === 'previous' ? 1 : 0);
  const end = codes.lastIndexOf('');
  if (first + end - start > 9_999_999_999) {
    return {error: 'A sequência ultrapassa o limite de 10 dígitos do código do produto.'};
  }

  const used = new Map<number, number>();
  codes.forEach((code, i) => { if (code) used.set(Number(code), i); });
  const entries: Entry[] = [];
  for (let i = start; i <= end; i++) {
    const n = first + i - start;
    if (codes[i]) {
      if (Number(codes[i]) !== n) {
        return {error: `O item ${i + 1} já tem o código ${codes[i]}, mas a sequência indicaria ${n}. Confira o número de referência ou preencha os intervalos manualmente.`};
      }
      continue;
    }
    const other = used.get(n);
    if (other !== undefined) return {error: `O código ${n} já está no item ${other + 1}. Confira o número de referência.`};
    entries.push({index: i, code: String(n)});
  }
  return {entries};
}
