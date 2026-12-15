// No real messaging adapter is implemented or enabled in G0.
export const integrationStatus=Object.freeze({provider:'mock',mode:'offline',externalActions:false});
export function previewDraft(text:string):Readonly<{text:string; delivered:false}> {
  if(typeof text!=='string'||!text.trim()||text.length>2000) throw new Error('INVALID_DRAFT');
  return Object.freeze({text,delivered:false});
}
