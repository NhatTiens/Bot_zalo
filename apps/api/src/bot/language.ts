// Local intent model. Training data is synthetic, never scraped from a user's groups.
// Only known n-grams enter the classifier. Raw fragments are discarded after parsing.
const seed = {
  OFFER: [
    'phu huynh tim gia su cho con',
    'can tim gia su day kem',
    'can gv dung lop',
    'can sv day online',
    'tuyen gia su gap',
    'lop moi dang can nguoi day',
    'tim nguoi kem con',
    'lich hoc hoc phi phi nhan lop',
    'yeu cau sinh vien co kinh nghiem',
    'gia su nao nhan duoc ib',
    'can gia su day tai nha',
    'can tim thay co day be',
    'lop can gia su hoc phi',
    'can gia su nu kem',
    'can giao vien day toan',
    'me tim co day kem',
    'phu huynh can tim gia su',
    'day cho hoc sinh cap hai',
  ],
  SEEKER: [
    'em la sinh vien can tim lop day',
    'minh muon tim lop de day',
    'em nhan day kem online',
    'em nhan gia su mon toan',
    'em can tim hoc sinh',
    'minh nhan day kem tai nha',
    'minh con trong lich nhan them lop',
    'em dang tim lop gia su',
    'em muon nhan lop',
    'co lop nao cho em xin',
    'anh chi co lop nao khong',
    'minh nhan kem rieng',
    'em la gia su nhan day',
    'em co the nhan day',
    'xin lop day kem',
    'em tim lop day online',
    'gv nhan day them',
    'gia su can tim lop',
  ],
  CHAT: [
    'cho em hoi lop nay con khong',
    'lop nay da co ai nhan chua',
    'da gui tin nhan roi',
    'xin phep hoi hoc phi',
    'cam on moi nguoi',
    'co ai biet khong',
    'mn cho minh hoi',
    'xin review trung tam',
    'ai co tai lieu cho em xin',
    'cho em xin thong tin',
    'lop nay sao roi',
    'co ai nhan chua',
    'hoi kinh nghiem di day',
    'lop nay con khong',
    'anh chi cho em hoi',
    'xin phep admin',
    'ai da day lop nay',
    'moi nguoi cho hoi',
  ],
};
type Intent = keyof typeof seed;
const classes = Object.keys(seed) as Intent[];
function tokens(s: string) {
  const w = s.match(/[a-z]+/g)?.slice(0, 160) ?? [];
  return [...new Set([...w, ...w.slice(1).map((x, i) => w[i] + ' ' + x)])];
}
const vocabulary = new Set<string>();
const corpus = classes.map((label) => {
  const freq = new Map<string, number>();
  let total = 0;
  for (const sample of seed[label])
    for (const t of tokens(sample)) {
      vocabulary.add(t);
      freq.set(t, (freq.get(t) ?? 0) + 1);
      total++;
    }
  return { label, freq, total };
});
export function intent(s: string) {
  const obs = tokens(s).filter((t) => vocabulary.has(t));
  const ranks = corpus
    .map((c) => ({
      label: c.label,
      score: obs.reduce(
        (sum, w) => sum + Math.log(((c.freq.get(w) ?? 0) + 1) / (c.total + vocabulary.size)),
        0
      ),
    }))
    .sort((a, b) => b.score - a.score);
  // Conservative abstention. This score never authorizes a match.
  const gap = ranks[0]!.score - ranks[1]!.score;
  if (
    /\b(?:cho (?:em|minh|toi) xin lop|xin lop (?:day|day kem|gia su)|(?:em|minh|toi) (?:muon |can )?(?:xin|tim) (?:them )?lop\b)/.test(
      s
    )
  )
    return 'SEEKER';
  if (
    /\b(?:em|minh|toi) (?:dang |muon )?(?:nhan day kem|nhan day them|tim lop (?:day|gia su)|can tim lop day|nhan gia su)\b/.test(
      s
    )
  )
    return 'SEEKER';
  if (
    /\b(?:lop nay con (?:khong|ko|k)|xin review trung tam|cho (?:minh|em) hoi|da co ai nhan chua)\b/.test(s)
  )
    return 'CHAT';
  if (/\b(?:phu huynh (?:can )?tim (?:thay|co|gia su)|can tim gia su|can gia su day kem)\b/.test(s))
    return 'OFFER';
  if (obs.length < 4 || !obs.some((t) => t.includes(' ')) || gap < 1.7) return 'UNKNOWN';
  return ranks[0]!.label;
}
// These transformations are bounded to a single line after splitting by offer.
// Keep ambiguous spelling changes separate from unambiguous abbreviations.
const variants: [RegExp, string][] = [
  [/\b(?:onll|onln|onlne|onine|onlien|onl|onlinee|truc tuyn|o[nm]line)\b/g, 'online'],
  [/\b(?:offll|ofline|offl|offln|offlien|offlinee)\b/g, 'offline'],
  [/\b(?:hphi|hocphi|thulao|tien cong|luong day)\b/g, 'hp'],
  [
    /\b(?:pnl|pnhanlop|phi nl|phi nhan l[o0]p|phi gt|phi gioi thieu|phi moi gioi|phi tt|phi dich vu)\b/g,
    'phi',
  ],
  [/\b(?:mien pnl|free pnl|mien phi nhan lop|khong thu phi nhan lop|kpnhanlop)\b/g, 'mien phi'],
  [/\b(?:y\.?cau|yeucau|y\.c)\b/g, 'yc'],
  [/\b(?:giao vien|gvien|g\.v)\b/g, 'gv'],
  [/\b(?:sinh vien|svien|s\.v)\b/g, 'sv'],
  [/\b(?:knghiem|kinhnghiem|kinh nghiem|k\.n)\b/g, 'kn'],
  [/\b(?:tieng a|t\.?anh|tienganh|anhvan|t anh|anh van)\b(?=\s*(?:(?:lop|l|khoi)\s*)?\d)/g, 'tieng anh'],
  [/\b(?:vatli|vatly|v\.ly)\b/g, 'vat ly'],
  [/\b(?:nvan|ngu van|nguvan)\b/g, 'van'],
  [/\b(?:khoi|lop|l)\s*[:.]\s*(?=\d)/g, 'lop '],
  [/\b(?:giao trinh|tai lieu)\s+mien phi\b/g, 'tai lieu phi 0%'],
  [/\b1h30(?:p|phut)?\s*\/\s*(?:b|buoi|ca)\b/g, '90p/b'],
  [/\b(?:mot|1)\s*(?:tieng|gio)\s*(?:ruoi|30\s*(?:p|phut)?)\b(?:\s*\/\s*(?:b|buoi|ca)\b)?/g, '90p/b'],
  [/\b([1-6](?:[.,]\d)?)\s*(?:tieng|gio)\s*(?:\/|moi)\s*(?:ca|b|buoi)\b/g, '$1h/b'],
  [/\b(\d{2,3})\s*(?:['’′]|ph\b|min\b)\s*(?:\/\s*(?:b|buoi|ca)\b)?/g, '$1p/b '],
  [/\b([1-7])\s*(?:ca|buoi|b)\s*(?:\/|mot |moi )\s*(?:tuan|t|tuan le|tuanx|t[u]?n|w)\b/g, '$1b/tuan'],
  [/\b(?:chon|xep|linh dong)\s+([1-7])\s*(?:ca|buoi|b)\b(?!\s*\/)/g, 'chon $1b/tuan'],
  [/\b(?:linh dong|tuy y|tu chon|chu dong xep)\b/g, 'linh hoat'],
  [/\b(?:trong |voi )?khung gio\s*(?=(?:tu )?\d)/g, 'khung '],
  [/\b(\d+(?:[.,]\d+)?)\s*cu\s*\/\s*(?:thang|thg)\b/g, '$1tr/thang'],
  [/\b(\d+(?:[.,]\d+)?(?:k|d|tr|tr\d+))\s*(?:cho |moi |mot |1 )\s*(?:buoi|b|ca)\b/g, '$1/b'],
  [/\b(\d+(?:[.,]\d+)?(?:k|d|tr|tr\d+))\s*\/\s*(?:buoi hoc|bui|buoii|buoy|ses)\b/g, '$1/b'],
  [/\b(?:1|mot)\s*buoi\s+(\d+(?:[.,]\d+)?k)\b/g, '$1/b'],
  [
    /\b(?:da tim thay (?:gv|gs)|da nhan du (?:gv|gs)|lop da co (?:gv|nguoi day)|da khoa lop|da full|nghi tuyen|lop da giao|lop da chot|da co nguoi day|lop da huy|het tuyen)\b/g,
    'da chot',
  ],
];
const special: [string, RegExp][] = [
  ['CERTIFICATE', /\b(?:chung chi|ielts|toeic|toefl|sat|hsk|co bang)\b/],
  ['PEDAGOGY', /\b(?:su pham|svsp|gvsp|dung chuyen nganh|dung nganh|dung lop)\b/],
  [
    'LANGUAGE',
    /\b(?:song ngu|day bang tieng anh|giao trinh nuoc ngoai|chuong trinh quoc te|cambridge|ibdp)\b/,
  ],
  ['TRIAL', /\b(?:day thu|hoc thu|test dau vao|thu viec|buoi dau mien phi)\b/],
  ['DEPOSIT', /\b(?:coc|dat coc|chuyen khoan truoc|dong truoc|tra truoc|giu cho|ung truoc)\b/],
  ['EXAM', /\b(?:luyen thi|on thi|thi chuyen|thi hsg|luyen de)\b/],
  ['EQUIPMENT', /\b(?:bang ve|but cam ung|co ipad|co may tinh|co laptop|bat camera)\b/],
  ['GROUP', /\b(?:day nhom|nhom \d|[2-9]\s*(?:be|hs|hoc sinh|ban hoc|anh em|chi em))\b/],
  ['SUPPORT', /\b(?:mat goc|lay lai goc|can kien nhan|kem sat|bao bai|bao cao sau moi buoi)\b/],
  ['PREFERENCE', /\b(?:uu tien|khuyen khich|neu duoc|mong muon)\b/],
  [
    'CONDITION',
    /\b(?:bat buoc|tuyet doi|yeu cau rieng|chi nhan|phai la|nam cuoi|tu nam [1-6]|sv (?:nam |nu )?nam [1-6](?!\s*(?:nam|b|buoi|tuan|thang|h|kn)\b))\b/,
  ],
];
export function understand(raw: string[]) {
  let spell = false,
    expanded = false;
  const lines = raw.map((original) => {
    if (/^(?:dc|dia chi|duong|trung tam|ttgs)\s*[:.-]/.test(original)) return original;
    let line = original.replace(
      /\b(?:hoc phi|hp)\s+(?:moi|1)\s+buoi\s*[:=-]?\s*(\d+(?:[.,]\d+)?k)\b(?!\s*\/)/g,
      'hp $1/b'
    );
    for (const [r, v] of variants) line = line.replace(r, v);
    expanded ||= line !== original;
    // Closed vocabulary + grade context, never guess arbitrary proper names or amounts.
    return line.replace(
      /\b(toam|taon|toang|toanx|t0an|toaan|toal|vat lyy|tieng anhh|tieng ahn|tieng ah|tieng an)\s*(?=(?:lop\s*|khoi\s*|l\s*)?(?:1[0-2]|[1-9])\b)/g,
      (_, name: string) => {
        spell = true;
        return (name.startsWith('tieng') ? 'tieng anh' : name.startsWith('vat') ? 'vat ly' : 'toan') + ' ';
      }
    );
  });
  const clean = lines.join(' ');
  const category = intent(raw.join(' '));
  // Remove only explicit waivers, keeping any later positive requirement.
  const requirements = clean.replace(
    /\b(?:khong|ko|k)\s+(?:(?:can|yeu cau|bat buoc|phai|thu)\s+)?(?:dat coc|coc|day thu|hoc thu|chung chi(?: ielts| toeic)?|ielts|toeic|bat camera|bang ve)\b/g,
    ' '
  );
  const conditions = special.filter(([, r]) => r.test(requirements)).map(([k]) => k);
  const uncertain = conditions.some((k) =>
    ['CERTIFICATE', 'PEDAGOGY', 'LANGUAGE', 'TRIAL', 'DEPOSIT', 'EQUIPMENT', 'GROUP', 'CONDITION'].includes(k)
  );
  const issues: string[] = [];
  if (spell) issues.push('SPELLING_REVIEW');
  if (category === 'CHAT' || category === 'SEEKER') issues.push('CHECK_INTENT');
  if (uncertain) issues.push('REVIEW_REQUIREMENT');
  if (
    /\b(?:khong|ko|k|chua)\s+(?:phai )?(?:mien phi|free)\b|\bphi\s*(?:chua chot|sau|ib|inbox|lien he|thoa thuan|bao sau|tu \d+)\b/.test(
      clean
    )
  )
    issues.push('AMBIGUOUS_FEE');
  if (
    /\b(?:chua chot|thuong luong|thoa thuan|deal|co the tang|du kien)\b/.test(clean) &&
    /\b(?:hp|luong|hoc phi|thu lao|\d+k)\b/.test(clean)
  )
    issues.push('PAY_ESTIMATE');
  if (
    /\b(?:khong|ko|k|chua)\s+(?:chap nhan|nhan|can|lay|tuyen)\s+(?:gs\s+)?(?:gv|sv|gstn|nam|nu)\b/.test(clean)
  )
    issues.push('REVIEW_REQUIREMENT');
  return { lines, issues, category, conditions, spell, expanded };
}
