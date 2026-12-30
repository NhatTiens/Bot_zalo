import type { Prisma } from '@prisma/client';
import { workbook } from '../data/xlsx';
import { fields, invalid } from '../auth/security';
import { requestHash, ContractError } from '../foundation/contracts';
import { indexDirectory, type Directory } from './directory';
import { riskModel, type Detail, type Peer } from './safety';
import { aggregate, windowInput, type Offer, type Application, type Jobs, type Cash } from './metrics';
import { plannerState } from './planning.service';
type Tx = Prisma.TransactionClient;
export async function screening(tx: Tx, wid: string, book: Directory, ids: string[]) {
  const look = indexDirectory(book);
  // Read only compact features. Cap the local reference population, never the requested decisions.
  const peers = await tx.$queryRaw<Peer[]>`
 SELECT id,jsonb_build_object(
  'code',details->'code','subject',details->'subject','safety',details->'safety',
  'sourceGroup',details->'sourceGroup','sourceSender',details->'sourceSender','centerKey',details->'centerKey',
  'analysis',jsonb_build_object('grade',details#>'{analysis,grade}','mode',details#>'{analysis,mode}','blocked',details#>'{analysis,blocked}'),
  'decision',jsonb_build_object('status',status,'pay',details#>'{decision,pay}','perHour',details#>'{decision,perHour}')) AS details
 FROM bot_decisions WHERE workspace_id=${wid}::uuid AND created_at>=now()-interval '90 days'
 ORDER BY created_at DESC,id DESC LIMIT 3000`;
  const notes = new Map<string, string[]>();
  if (ids.length)
    for (const r of await tx.botRiskNote.findMany({
      where: { workspaceId: wid, decisionId: { in: ids } },
      select: { signal: true, decisionId: true },
    })) {
      const group = notes.get(r.decisionId) ?? [];
      group.push(r.signal);
      notes.set(r.decisionId, group);
    }
  const model = riskModel(peers);
  return (raw: unknown, id: string) => {
    const d = (raw ?? {}) as Detail;
    return model(id, d, look(d), notes.get(id));
  };
}
export async function report(tx: Tx, wid: string, book: Directory, raw: unknown) {
  const b = fields(raw, ['range', 'grain'], ['exportRevision']);
  if (
    'exportRevision' in b &&
    (typeof b.exportRevision !== 'string' || !/^[0-9a-f]{64}$/.test(b.exportRevision))
  )
    throw invalid();
  const w = windowInput({ range: b.range, grain: b.grain }),
    from = new Date(w.from + 'T00:00:00+07:00'),
    end = new Date(w.until + 'T00:00:00+07:00');
  const offers = await tx.$queryRaw<Offer[]>`
 SELECT id,status,to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,
 EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS hour,
 details->>'sourceGroup' AS "sourceGroup",details->>'centerKey' AS "centerKey",
 details#>>'{decision,pay,unit}' AS unit,
 CASE WHEN details#>>'{decision,feeAssumed}'='false' THEN (details#>>'{decision,fee}')::float8 END AS fee,
 (details#>>'{decision,perSession}')::float8 AS pay,
 CASE WHEN jsonb_typeof(details#>'{decision,schedule}')='array' THEN jsonb_array_length(details#>'{decision,schedule}') END AS sessions
 FROM bot_decisions WHERE workspace_id=${wid}::uuid AND created_at>=${from} AND created_at<${end} LIMIT 20001`;
  if (offers.length > 20000) throw new ContractError(422, 'REPORT_RANGE', 'Shorten the reporting window');
  const jobs = await tx.$queryRaw<Jobs[]>`
 SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,count(*)::int AS count
 FROM worker_jobs WHERE workspace_id=${wid}::uuid AND created_at>=${from} AND created_at<${end} AND status='DONE' GROUP BY 1`;
  const apps = await tx.$queryRaw<Application[]>`
 SELECT a.id,a.status,to_char(a.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,
 a.source->>'decisionId' AS "decisionId",a.source->>'group' AS "sourceGroup",d.details->>'centerKey' AS "centerKey"
 FROM tutor_applications a LEFT JOIN bot_decisions d ON d.workspace_id=a.workspace_id AND d.id::text=a.source->>'decisionId'
 WHERE a.workspace_id=${wid}::uuid AND a.created_at>=${from} AND a.created_at<${end}`;
  const cash = await tx.$queryRaw<Cash[]>`
 SELECT to_char(occurred_on,'YYYY-MM-DD') AS day,
 sum(CASE WHEN kind='RECEIPT' THEN amount_vnd ELSE 0 END)::bigint AS receipts,
 sum(CASE WHEN kind='REFUND' THEN amount_vnd ELSE 0 END)::bigint AS refunds,
 sum(CASE WHEN kind='EXPENSE' THEN amount_vnd WHEN kind='EXPENSE_REVERSAL' THEN -amount_vnd ELSE 0 END)::bigint AS expenses
 FROM finance_entries WHERE workspace_id=${wid}::uuid AND occurred_on>=${w.from}::date AND occurred_on<${w.until}::date GROUP BY 1`;
  const { data } = await plannerState(tx, wid);
  const report = aggregate(w, book, offers, jobs, apps, new Map(data.labels.map((x) => [x.id, x.won])), cash);
  const revision = requestHash(report);
  if (!b.exportRevision) return { ...report, revision, externalActions: false };
  if (revision !== b.exportRevision)
    throw new ContractError(409, 'REPORT_CHANGED', 'Refresh report before export');
  const bytes = reportFile(report);
  if (bytes.length > 5500000) throw new ContractError(413, 'EXPORT_LIMIT', 'Shorten the reporting window');
  return { xlsx: bytes.toString('base64'), externalActions: false };
}
export function reportFile(r: ReturnType<typeof aggregate>) {
  const sources = (items: typeof r.groups) =>
    items.length
      ? items.map((i) => ({
          Nguồn: i.name,
          Lớp: i.offers,
          'Phù hợp': i.matched,
          'Hồ sơ': i.applied,
          'Đã nhận': i.won,
          'Không nhận được': i.lost,
          'Thành công (%)': i.winRate,
        }))
      : [{ Nguồn: 'Chưa có dữ liệu' }];
  const info = [
    ['Từ ngày (giờ Việt Nam)', r.window.from],
    ['Đến trước ngày', r.window.until],
    ['Độ chia', r.window.grain],
    ['Tin Worker xử lý xong', r.messages],
    ['Lớp theo môn sau lọc trùng', r.offers],
    ['Lớp phù hợp', r.matched],
    ['Cần xem lại', r.review],
    ['Bị loại', r.rejected],
    ['Phù hợp (%)', r.matchRate],
    ['Lớp phù hợp đã đăng ký nhanh', r.converted],
    ['Đăng ký nhanh (%)', r.applyRate],
    ['Hồ sơ tạo trong kỳ', r.applied],
    ['Đã nhận', r.won],
    ['Không nhận được', r.lost],
    ['Chưa rõ', r.unknown],
    ['Thành công trên hồ sơ rõ kết quả (%)', r.winRate],
    ['Giờ ghi nhận nhiều lớp phù hợp nhất', r.peak],
    ['Lớp đủ thông tin ước tính', r.valued],
    ['Tiềm năng 28 ngày sau phí, chưa loại trùng lịch (đ)', r.potential],
    ['Đã thu toàn sổ (đ)', r.receipts],
    ['Hoàn tiền (đ)', r.refunds],
    ['Chi phí sau hoàn tác (đ)', r.expenses],
    ['Thực thu sau chi (đ)', r.net],
  ];
  return workbook(
    {
      Tong_quan: info.map(([a, b]) => ({ 'Chỉ tiêu': a, 'Giá trị': b })),
      Xu_huong: r.series.map((i) => ({
        'Đầu kỳ': i.period,
        Tin: i.messages,
        Lớp: i.offers,
        'Phù hợp': i.matched,
        'Đăng ký': i.applied,
        'Đã nhận': i.won,
        'Không nhận được': i.lost,
        'Thu sau chi (đ)': i.cash,
      })),
      Nhom: sources(r.groups),
      Trung_tam: sources(r.centers),
      Khung_gio: r.hours.map((i) => ({ 'Giờ Việt Nam': i.hour, Lớp: i.offers, 'Phù hợp': i.matched })),
    },
    true
  );
}
