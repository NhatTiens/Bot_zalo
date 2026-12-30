const checklist = [
  [
    'S04',
    'Giao diện và hàng đợi',
    'Mở Vận hành, bật nguồn Demo và thử một lớp mới rồi đăng lại. Xác nhận không báo trùng.',
  ],
  [
    'S05',
    'Sao lưu và phục hồi',
    'Kiểm tra bản sao của hồ sơ đã dùng và kết quả phục hồi vào vùng Demo tạm. Giữ khóa khôi phục riêng.',
  ],
  [
    'S06',
    'Bộ lọc, AI và đọc ảnh',
    'Đối chiếu mã lớp, học phí, lịch và trạng thái khi phân tích bài mẫu và ảnh OCR. Kiểm tra một lớp cần duyệt.',
  ],
  [
    'S07',
    'Nguồn Zalo cá nhân',
    'Dùng nhóm được phép. Kiểm tra đúng nhóm, tin tự gửi bị bỏ qua và phiên lưu được mở lại đúng tài khoản.',
  ],
  [
    'S08',
    'Thông báo trên iPhone',
    'Khóa màn hình, gửi thử từ tài khoản khác trong nhóm thử. Mở thông báo và đối chiếu đúng lớp.',
  ],
  [
    'S09',
    'Mạng và khởi động lại',
    'Kiểm tra chế độ chạy nền, khôi phục mạng và đăng nhập Windows trở lại. Chỉ nối lại các nhóm đã cho phép.',
  ],
  [
    'S10',
    'Dừng khẩn cấp',
    'Dừng Worker, đóng và mở lại. Kiểm tra Worker vẫn tắt và quyền tự theo dõi đã bị hủy.',
  ],
  [
    'S11',
    'Quyền truy cập và dữ liệu',
    'Rà soát quyền iPhone, trạng thái kết nối riêng, phạm vi nhóm và nội dung báo cáo xuất ra.',
  ],
];
const format = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const time = (at) =>
  new Date(at).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
export async function releaseView({ el, block, api, button, message, render }) {
  const { metrics } = await api('GET', 'tutor-worker/operations');
  const r = metrics.release;
  if (!r)
    return [
      block(
        'Chưa đọc được kết quả G15.25',
        message('Dùng đúng tài khoản Windows. Kiểm tra bằng lệnh Status trong hướng dẫn G15.25.'),
        button('Kiểm tra lại', render)
      ),
    ];
  const wrap = (cls, ...nodes) => {
    const n = el('div', undefined, cls);
    n.append(...nodes);
    return n;
  };
  const label = (s, k = '') => el('span', s, 'rel-label ' + k);
  const metric = (title, value) => wrap('rel-kpi', el('small', title), el('strong', value));
  const checked = checklist.filter(([k]) => r.checks[k]?.passed).length;
  const completed = checked + Number(!!r.quick) + Number(!!r.long && !r.pending.includes('PERFORMANCE'));
  const goal = checklist.length + 2;
  const bar = el('progress');
  bar.max = goal;
  bar.value = completed;
  bar.setAttribute('aria-label', 'Số mục nghiệm thu đạt');
  const state = { STABLE: 'Đã nghiệm thu trên máy này', READY: 'Đủ điều kiện xác nhận', RC: 'Đang kiểm thử' }[
    r.status
  ];
  const summary = wrap(
    'rel-summary',
    wrap(
      'rel-row',
      el('small', 'BOT ZALO   /   G15.25'),
      label(
        r.status === 'STABLE' ? 'Stable cục bộ' : r.status === 'READY' ? 'Chờ xác nhận' : 'Bản thử nghiệm',
        r.status === 'STABLE' ? 'good' : ''
      )
    ),
    wrap('rel-row', el('h2', state), el('b', completed + ' / ' + goal + ' mục đạt')),
    bar,
    message(
      r.status === 'STABLE'
        ? 'Đã xác nhận lúc ' + time(r.finalized)
        : r.status === 'READY'
          ? 'Chạy Finalize trong PowerShell để xác nhận phiên bản trên máy này.'
          : 'Kết quả dùng chung cho bản cài trên máy này. Các bước kiểm tra thực tế cần chủ máy xác nhận.'
    ),
    wrap(
      'rel-row',
      el('small', 'Mã bản cài  ' + r.build.slice(0, 12)),
      wrap(
        'rel-buttons',
        button('Tải lại kết quả', render),
        button(
          'Xuất báo cáo JSON',
          () => {
            const url = URL.createObjectURL(
              new Blob([JSON.stringify(r, null, 2) + '\n'], { type: 'application/json' })
            );
            const a = el('a');
            a.href = url;
            a.download = 'G15.25-report.json';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
          },
          true
        )
      )
    )
  );
  const q = r.quick?.data,
    b = q?.load;
  const quick = block(
    'S03 · Kiểm thử tự động',
    q
      ? wrap(
          'rel-metrics',
          metric('Bài kiểm thử', format(q.passed) + ' / ' + format(q.tests)),
          metric('Tình huống lọc', b.cases + ' / 40'),
          metric('Sự kiện mẫu', format(b.events)),
          metric('Tin bỏ do đầy', format(b.dropped))
        )
      : message(
          {
            RUNNING: 'Đang kiểm thử hoặc lần trước bị gián đoạn. Kiểm tra cửa sổ PowerShell.',
            FAILED: 'Lần chạy gần nhất gặp lỗi. Kiểm tra dòng lỗi đầu tiên.',
            NEW: 'Chạy Quick bằng PowerShell để ghi kết quả tự động.',
          }[r.phase]
        ),
    ...(q
      ? [
          message(
            'Đã kiểm tra Demo, phục hồi, OCR và push giả lập lúc ' +
              time(r.quick.at) +
              '. Tốc độ bộ lọc mẫu đạt ' +
              format(b.rate) +
              ' sự kiện/giây.'
          ),
        ]
      : [])
  );
  const items = checklist.map(([key, title, desc]) => {
    const entry = r.checks[key],
      d = el('details'),
      s = el('summary');
    s.append(
      el('span', key, 'rel-index'),
      el('b', title),
      entry ? label(entry.passed ? 'Đã đạt' : 'Cần kiểm tra', entry.passed ? 'good' : 'bad') : label('Chờ thử')
    );
    d.append(s, message(desc));
    if (entry) d.append(el('small', 'Ghi nhận lúc ' + time(entry.at)));
    return d;
  });
  const manual = block(
    'Kiểm tra trên thiết bị · ' + checked + '/8',
    message('Mở từng mục để xem cách thử. Xác nhận kết quả bằng PowerShell theo hướng dẫn G15.25.'),
    ...items
  );
  manual.classList.add('rel-checks');
  const duration = block(
    'S12 · Chạy liên tục',
    message('Cần một phiên từ 24 đến 72 giờ. Các lần chạy ngắn được ghi riêng.')
  );
  for (const [name, run] of [
    ['Nghiệm thu', r.long],
    ['Chẩn đoán', r.short],
  ]) {
    if (!run) continue;
    const x = run.data;
    duration.append(
      wrap('rel-row', el('b', name + ' · ' + format(x.minutes) + ' phút'), el('small', time(run.at))),
      wrap(
        'rel-metrics',
        metric('CPU lúc rảnh', format(x.idlePercent) + '%'),
        metric('RAM cao nhất', format(x.peakMiB) + ' MiB'),
        metric('P95 phân tích', format(x.parseP95) + ' ms'),
        metric('P95 gọi gửi', format(x.pushP95) + ' ms')
      ),
      message(
        format(x.cycles) +
          ' chu kỳ, ' +
          format(x.pushes) +
          ' lần gửi mô phỏng. ' +
          (x.memoryWarning ? 'Có cảnh báo bộ nhớ.' : 'Không ghi nhận cảnh báo bộ nhớ.')
      )
    );
  }
  if (r.pending.includes('PERFORMANCE')) duration.append(label('Chưa đạt tiêu chí hiệu năng', 'bad'));
  duration.append(
    message(
      'Mục tiêu CPU dưới 3%, RSS dưới 300 MiB, P95 phân tích dưới 100 ms và P95 gọi gửi dưới 2.000 ms. Số liệu đo trên tiến trình chính.'
    )
  );
  return [summary, quick, manual, duration];
}
