// G15.9: isolate each posting BEFORE extracting any money, fees or requirements.
// Parsing is deterministic and local. The original body is never part of a result.
import { invalid } from '../auth/security.ts';

export const fold = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
const header =
  /^(?:[\[(]\s*)?(?:(?:ma(?:\s+(?:so|lop|lh))?|msl?|ml|code|id(?: lop)?|lop)(?:\s*[:#.-]\s*|\s+))?(?:#|\[|\()?\s*([a-z]{1,5}[-_]?\d{2,8}|\d{5,8})(?:[\])]|(?=$|[\s.:,-]))/;
const subjectStart =
  /^(?:can (?:tim )?(?:gs|gia su|gv|sv)\s+(?:day\s+)?)?(?:day |kem )?(?:toan|toann|toam|taon|t0an|tieng anhh|vat l[yi]|ly|hoa|van|ngu van|tieng anh|anh|ta|sinh hoc|dia ly|lich su|tin hoc|python)\s*(?:lop|khoi|l)?\s*(?:1[0-2]|[1-9])\b/;
const compactSubject =
  /^(?:toan|toam|taon|toann|toaan|anh|ly|li|hoa|van|sinh|ta|lop|l|q|p|phi|hp|tg)(?:[1-9]|1[0-2]|[1-9]\d{1,2})$/;
const skipLine = /^(?:lien he|lh|inbox|ib|sdt|dt|zalo|hotline|https?:\/\/|phone|contact|dang ky)\b/;
const hint =
  /\b(?:t[2-7]|thu [2-7]|hoc phi|truc tuyen|online|offline|[0-9]+k|gia su|hoc sinh|mon|lich|gv|sv)\b/;
const intro = /^(?:danh sach|cac lop|tong hop|cap nhat|lop moi|tuyen dung|trung tam|thong bao|chot ngay)\b/;
export type Block = { code: string | null; lines: string[]; center?: string };
export function splitPosts(input: string, observe?: (lines:string[])=>void): Block[] {
  const raw = fold(input)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/[‐‑–—−]/g, '-')
    .replace(/\r\n?/g, '\n')
    .replace(/[\p{Extended_Pictographic}\u2022\u25aa\u25cf\u25ba\u2713]+/gu, '\n')
    // A new explicit marker can follow a full offer even without a newline.
    .replace(/(?:[|;]| \/\/+ )/g, '\n')
    .replace(
      /(^|[\s.,!])(?=(?:(?:ma lop|msl?|ml|code)\s*[:#-]\s*|#)(?:[a-z]{1,5}[-_]?\d{2,8}|\d{5,8})\b)/g,
      '$1\n'
    )
    .replace(/(%|\/(?:buoi|b|ca|thang))\s*[,.-]?\s+(?=[a-z]{1,5}[-_]?\d{3,8}[.:]\s)/g, '$1\n')
    .replace(/(^|\n)\s*(?:stt\s*)?\(?(\d{1,2})\)\s*/g, '$1$2) ')
    .replace(/([.!])\s+(?=(?:ms|ma lop|ml|[a-z]{1,5}[-_]?\d{2,8}[.:]))/g, '$1\n');
  const blocks: Block[] = [];
  // Comments excluded by the class parser can still contain payment requests.
  // Keep them ephemeral and separate for each post, never part of its fingerprint.
  const extra = new Map<Block,string[]>(), preamble:string[]=[];
  function aside(line:string){
    if(!observe)return;
    if(!cur.code&&!cur.lines.length&&!blocks.length){preamble.push(line);return}
    const bucket=extra.get(cur)??[];bucket.push(line);extra.set(cur,bucket);
  }
  let cur: Block = { code: null, lines: [] };
  let blank = false;
  let headerCenter: string | undefined;
  function flush() {
    if (!cur.lines.length && !cur.code) return;
    if (blocks.length >= 12) throw invalid();
    if (headerCenter && !cur.center) cur.center = headerCenter;
    blocks.push(cur);
    cur = { code: null, lines: [] };
  }
  for (const row of raw.split('\n')) {
    let line = row
      .replace(/\s+/g, ' ')
      .replace(/^[\s*>+=~-]+/, '')
      .trim();
    if (!line) {
      blank = true;
      continue;
    }
    if (skipLine.test(line) || /^(?:\+?84|0)(?:[ .-]?\d){8,10}(?:\s|$)/.test(line)) {aside(line);continue;}
    // Explicit centre lines only. They are discarded before parsing a location or a subject.
    const marker = line.match(
      /^(?:(?:trung tam(?: gia su)?|ttgs)\s*[:.-]?\s+|(?:trung tam(?: gia su)?|ttgs|nguon|tt)\s*:\s*)(.{2,100})$/
    );
    if (marker && !/\b(?:lop \d|t[2-7]|hp:|online|offline|[a-z]{1,5}\d{3,8})\b/.test(marker[1]!)) {
      if (!cur.code && !cur.lines.length) headerCenter = marker[1]!;
      else if (blank && cur.lines.length) {
        flush();
        headerCenter = marker[1]!;
      } else cur.center = marker[1]!;
      continue;
    }
    const numbered = /^(?:lop\s+)?\d{1,2}\s*[).:-]\s+/.test(line);
    if (numbered) line = line.replace(/^(?:lop\s+)?\d{1,2}\s*[).:-]\s+/, '');
    const match = line.match(header);
    const coded =
      match && !compactSubject.test(match[1]!) && !/^(?:t[2-7]{2,6}|l(?:10|11|12)|0\d{4,})$/.test(match[1]!);
    if (coded) {
      if (
        !cur.code &&
        !cur.lines.some(
          (x) => subjectStart.test(x) || /^mon\b/.test(x) || /\b(?:toan|van|hoa|anh|ly)\b/.test(x)
        )
      ) {
        if(observe&&!blocks.length)preamble.push(...cur.lines);
        cur.lines = [];
      }
      flush();
      cur.code = match[1]!.replace(/[-_]/g, '').toUpperCase();
      line = line
        .slice(match[0].length)
        .replace(/^[\s.:\]-]+/, '')
        .trim();
    } else if (
      cur.lines.length &&
      subjectStart.test(line) &&
      (numbered || blank || cur.lines.some((l) => /\d(?:k|tr)?\s*\/|^(?:phi|hp|hoc phi)\b/.test(l)))
    )
      flush();
    if (!cur.code && !cur.lines.length && intro.test(line) && !/\d{1,2}\b/.test(line)) {aside(line);continue;}
    if (line) cur.lines.push(line);
    blank = false;
  }
  flush();
  const kept=blocks.length<=1?blocks:blocks.filter((b) => b.code || b.lines.some((l) => subjectStart.test(l) || hint.test(l)));
  if(observe)for(const b of kept)observe([...preamble,...b.lines,...(extra.get(b)??[])]);
  return kept;
}

const words: Record<string, string> = { hai: '2', ba: '3', tu: '4', nam: '5', sau: '6', bay: '7' };
export function canonical(line: string): string {
  return line
    .replace(/\b(?:onl|on-line|onlien|onilne|onine|truc tuyen|gg meet)\b/g, 'online')
    .replace(/\b(?:off|offl|ofline|off-line|tai nha|tai gia)\b/g, 'offline')
    .replace(/\b(?:toann|toasn|toans)\b/g, 'toan')
    .replace(/\b(?:tienganh|t\.anh|anh van|english)\b/g, 'tieng anh')
    .replace(/\b(?:hs|hoc sinh)\s+(?:lop\s+)?(?=\d)/g, 'lop ')
    .replace(/\b(toan|van|anh|ly|hoa|sinh|ta|lop|khoi|l)(?=\d)/g, '$1 ')
    .replace(
      /\b(?:khong|ko|k|kh)\s+(?:can|yeu cau|doi hoi)\s*:?\s*(?:co\s+)?(?:kn|kinh nghiem)\b/g,
      'khong can kn'
    )
    .replace(/\b(?:y\/?c|yeu cau|doi tuong|uu tien gs)\b\s*[:=-]?\s*/g, (match) =>
      /^uu tien/.test(match) ? 'yeu cau: uu tien ' : 'yeu cau: '
    )
    .replace(/\b(?:kn|kinh nghiem)\s*(?:tu|toi thieu|it nhat|tren)\s*(\d+)\s*nam\b/g, 'kn $1 nam')
    .replace(/\b(?:kinh nghiem|k\.n)\b/g, 'kn')
    .replace(/\b(?:k|ko|khong|kh)\s+(?=(?:nhan|lay|can|phi|yeu cau|day|hoc|online|offline)\b)/g, 'khong ')
    .replace(
      /\b(?:thoi gian|lich hoc|lich day|khung gio|lich(?! su\b)|tg|gio hoc|lichh)\b\s*[:=-]?\s*/g,
      'lich: '
    )
    .replace(/\b(?:dia chi|d\/?c|khu vuc|dia diem|kv)\b\s*[:=-]?\s*/g, 'dc: ')
    .replace(/\b(?:hoc phi du kien|hoc phi|hp|thu lao|luong)\b\s*[:=-]?\s*/g, 'hp: ')
    .replace(/\b(?:le phi|phi nhan lop|phi lop|phi gs|phi dich vu|phi trung tam|pnl)\b/g, 'phi')
    .replace(/\b(?:khong|ko|k)\s+(?:duoc\s+)?(?:mien phi|free)\b/g, 'phi chua ro')
    .replace(
      /\b(?:khong phi|free(?: phi)?|mien phi(?: nhan lop)?|0 phi|khong thu phi|khong mat phi)\b/g,
      'phi 0%'
    )
    .replace(/\bphi\s*[:=-]?\s*(?:mien|free|khong|0(?:d| dong)?)\b(?![.,]\d|\s*%)/g, 'phi 0%')
    .replace(/\bthu\s*(hai|ba|tu|nam|sau|bay)\b/g, (_, day) => 't' + words[day])
    .replace(/\bthu\s*([2-7])\b/g, 't$1')
    .replace(/\bchu nhat\b/g, 'cn')
    .replace(/\b(t[2-7])\s+(?:va|&)\s+cn\b/g, '$1,cn')
    .replace(/\bt([2-7]{2,6})\b/g, (_, ds: string) => 't' + ds.split('').join(','))
    .replace(
      /\b(t[2-7])((?:\s*(?:[-+&,/.]|va)\s*t?[2-7]\b)+)/g,
      (_, first: string, rest: string) => first + ',' + rest.match(/[2-7]/g)!.join(',')
    )
    .replace(/\b([1-7])\s*(?:buoi|b|buoy)\s*(?:\/|moi|1)\s*(?:tuan|t|tuan le|week)\b/g, '$1b/tuan')
    .replace(/\b(?:tuan|moi tuan)\s*([1-7])\s*(?:buoi|b)\b/g, '$1b/tuan')
    .replace(/\b(\d{1,2})\s*(?:gio|g|h)\s*(\d\d)\s*(?:phut|p)?\s*\/\s*(?:buoi|b)\b/g, (_, h, m) =>
      Number(m) < 60 ? Number(h) * 60 + Number(m) + 'p/b' : '0p/b'
    )
    .replace(/\b(\d{1,2})\s*(?:gio|g)\s*(\d{2})?\b(?!\s*\/)/g, '$1h$2')
    .replace(/\b(\d{1,2})h\s*ruoi\b/g, '$1h30')
    .replace(/\b(?:moi buoi|buoi hoc|thoi luong)\s*:?\s*(\d{1,3})\s*(?:phut|p)\b/g, '$1p/b')
    .replace(
      /\b(?:moi buoi|buoi hoc|thoi luong)\s*:?\s*(\d)h(\d{2})?\b/g,
      (_, h, m) => Number(h) * 60 + Number(m || 0) + 'p/b'
    )
    .replace(
      /\b(?:moi buoi|buoi hoc|thoi luong)\s*:?\s*(\d[.,]\d+)\s*(?:gio|tieng|h)\b/g,
      (_, h) => Number(h.replace(',', '.')) * 60 + 'p/b'
    )
    .replace(/\b(\d+(?:[.,]\d+)?)\s*(?:nghin|ngan|k)\b/g, '$1k')
    .replace(/\b(\d+(?:[.,]\d+)?)\s*trieu\b/g, '$1tr')
    .replace(/\b(\d{1,3}),(\d{3})(?:,(\d{3}))?\b/g, (_, a, b, c) => a + b + (c || ''))
    .replace(/(\d)\s*(?:vnd|dong|d|₫)(?=\s*\/)/g, '$1')
    .replace(/\/\s*(\d{1,2})\s*(?:buoi|b)\b/g, '/$1b')
    .replace(/\btu\s+(\d{1,2}(?:h|:)\d{0,2})\s*(?:-|den)\s*(?=\d{1,2}(?:h|:))/g, '$1-')
    .replace(
      /\b(\d+(?:[.,]\d+)?(?:k|tr|d)?)\s*\/\s*(\d(?:[.,]\d+)?)h\b/g,
      (_, price, h) => price + '/b ' + Number(h.replace(',', '.')) * 60 + 'p/b'
    )
    .replace(/\b(\d+(?:[.,]\d+)?(?:k|tr|d)?)\s*\/\s*(\d{2,3})\s*(?:p|phut)\b/g, '$1/b $2p/b')
    .replace(/(?:\/|\bmoi )\s*(?:buoi|ca|b)\b/g, '/b')
    .replace(/\/\s*(?:tieng|gio)\b/g, '/h')
    .replace(/\/\s*(?:th|thg)\b/g, '/thang')
    .replace(/\s+/g, ' ')
    .trim();
}

// Only known district/municipality labels can be copied to persistent history.
const districts: Record<string, string> = {
  'thu duc': 'Thủ Đức',
  'binh thanh': 'Bình Thạnh',
  'tan binh': 'Tân Bình',
  'phu nhuan': 'Phú Nhuận',
  'go vap': 'Gò Vấp',
  'tan phu': 'Tân Phú',
  'binh tan': 'Bình Tân',
  'binh chanh': 'Bình Chánh',
  'nha be': 'Nhà Bè',
  'hoc mon': 'Hóc Môn',
  'cu chi': 'Củ Chi',
  'can gio': 'Cần Giờ',
  'bien hoa': 'Biên Hòa',
  'di an': 'Dĩ An',
  'thuan an': 'Thuận An',
  'long khanh': 'Long Khánh',
  'cau giay': 'Cầu Giấy',
  'thanh xuan': 'Thanh Xuân',
  'ha dong': 'Hà Đông',
  'ba dinh': 'Ba Đình',
  'dong da': 'Đống Đa',
  'hoang mai': 'Hoàng Mai',
  'hai ba trung': 'Hai Bà Trưng',
  'nam tu liem': 'Nam Từ Liêm',
  'bac tu liem': 'Bắc Từ Liêm',
  'tay ho': 'Tây Hồ',
  'long bien': 'Long Biên',
  'hoan kiem': 'Hoàn Kiếm',
  'ha noi': 'Hà Nội',
  'da nang': 'Đà Nẵng',
  'ho chi minh': 'TP.HCM',
  hcm: 'TP.HCM',
  tphcm: 'TP.HCM',
  'binh duong': 'Bình Dương',
  'dong nai': 'Đồng Nai',
  'can tho': 'Cần Thơ',
  'hai phong': 'Hải Phòng',
};
export function areaKey(s: string) {
  return fold(s)
    .replace(/\b(?:q\.?\s*|quan\s*)(1[0-2]|[1-9])\b/g, 'quan $1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
export function areaLabel(s: string | null): string | null {
  if (!s) return null;
  const area = ' ' + areaKey(s) + ' ';
  const num = area.match(/ quan (1[0-2]|[1-9]) /);
  if (num) return 'Quận ' + num[1];
  for (const [name, pretty] of Object.entries(districts)) if (area.includes(' ' + name + ' ')) return pretty;
  return null;
}
export function areaMatches(area: string, value: string) {
  const actual = areaKey(area),
    asked = areaKey(value);
  return (
    !!asked &&
    ((' ' + actual + ' ').includes(' ' + asked + ' ') ||
      (!!areaLabel(asked) && areaLabel(asked) === areaLabel(actual) && areaKey(areaLabel(asked)!) === asked))
  );
}
