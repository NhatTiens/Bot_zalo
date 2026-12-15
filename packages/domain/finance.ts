export type Entry = Readonly<{id:string; kind:'receipt'|'refund'; amountVnd:number}>;
// Educational G0 primitive: cash received, not accrued revenue or receivable.
export function netCash(entries:readonly Entry[]):number {
  const seen=new Set<string>(); let sum=0;
  for(const e of entries){
    if(typeof e.id!=='string'||!e.id.trim()||seen.has(e.id)) throw new Error('INVALID_OR_DUPLICATE_ENTRY');
    if(!Number.isSafeInteger(e.amountVnd)||e.amountVnd<=0||!['receipt','refund'].includes(e.kind)) throw new Error('INVALID_ENTRY');
    seen.add(e.id); sum+=e.kind==='receipt'?e.amountVnd:-e.amountVnd;
    if(!Number.isSafeInteger(sum)) throw new Error('AMOUNT_OVERFLOW');
  }
  return sum;
}
