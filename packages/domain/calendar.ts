export type Slot = Readonly<{day:number; start:number; end:number}>;
export function validateSlot(s:Slot):void {
  if (!Number.isInteger(s.day) || s.day<1 || s.day>7 || !Number.isInteger(s.start) || !Number.isInteger(s.end) || s.start<0 || s.end>1440 || s.start>=s.end) throw new Error('INVALID_SLOT');
}
// ISO weekday 1=Monday, 7=Sunday. Same-day, weekly slots only in G0.
export function conflicts(a:Slot,b:Slot,gap=0):boolean {
  validateSlot(a); validateSlot(b);
  if (!Number.isInteger(gap)||gap<0||gap>1440) throw new Error('INVALID_GAP');
  // Weekly circular timeline, including gaps across midnight and Sunday/Monday.
  const startA=(a.day-1)*1440+a.start, endA=(a.day-1)*1440+a.end;
  const startB=(b.day-1)*1440+b.start, endB=(b.day-1)*1440+b.end;
  return [-10080,0,10080].some(shift=>startA<endB+shift+gap && startB+shift<endA+gap);
}
