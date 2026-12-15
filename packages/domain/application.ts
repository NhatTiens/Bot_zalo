export type ApplicationState='DISCOVERED'|'REVIEW'|'DRAFT_READY'|'CONFIRMED'|'REJECTED'|'CANCELLED';
const transitions:Record<ApplicationState,readonly ApplicationState[]>={DISCOVERED:['REVIEW','REJECTED','CANCELLED'],REVIEW:['DRAFT_READY','REJECTED','CANCELLED'],DRAFT_READY:['CONFIRMED','REJECTED','CANCELLED'],CONFIRMED:[],REJECTED:[],CANCELLED:[]};
// G0 confirmation is a local record, not an external message or proof of assignment.
export function transition(from:ApplicationState,to:ApplicationState,confirmedByUser=false):ApplicationState {
  if(!transitions[from]?.includes(to)) throw new Error('INVALID_TRANSITION');
  if(to==='CONFIRMED'&&!confirmedByUser) throw new Error('CONFIRMATION_REQUIRED');
  return to;
}
