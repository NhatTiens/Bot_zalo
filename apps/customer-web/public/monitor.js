// G15.21–22. All strings (including names and codes) go through textContent.
import { riskCard } from './analysis.js';
import { quick } from './desk.js';
const pct = (v) => (v === null ? '—' : v.toLocaleString('vi-VN') + '%');
const num = (v) => v.toLocaleString('vi-VN');
const hour = (n) => String(n).padStart(2, '0') + 'h';
const subjects = {
  Toan: 'Toán',
  Ly: 'Vật lý',
  Anh: 'Tiếng Anh',
  Hoa: 'Hóa',
  Van: 'Ngữ văn',
  Su: 'Lịch sử',
  Dia: 'Địa lý',
  Sinh: 'Sinh học',
  Tin: 'Tin học',
};
const labels = { MATCHED: 'Phù hợp', REVIEW: 'Chờ xem', REJECTED: 'Bị loại' };
function graph(points, label) {
  const create = (tag, attr = {}) => {
    const x = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attr)) x.setAttribute(k, String(v));
    return x;
  };
  const svg = create('svg', { viewBox: '0 0 860 194', role: 'img', 'aria-label': label });
  const high = Math.max(1, ...points.map((p) => p.offers));
  const step = 810 / points.length;
  for (const mark of [...new Set([0, Math.round(high / 2), high])]) {
    const y = 160 - (140 * mark) / high;
    const text = create('text', { x: 35, y: y + 4, 'text-anchor': 'end' });
    text.textContent = mark;
    svg.append(create('line', { x1: 43, x2: 855, y1: y, y2: y }), text);
  }
  const interval = Math.ceil(points.length / 8);
  points.forEach((p, i) => {
    const cx = 43 + step * (i + 0.5),
      width = Math.max(1, Math.min(52, step * 0.72));
    const col = create('g'),
      tip = create('title');
    tip.textContent = p.period + ' · ' + p.offers + ' lớp · ' + p.matched + ' phù hợp';
    col.append(tip);
    for (const k of ['offers', 'matched']) {
      const height = (140 * p[k]) / high;
      col.append(
        create('rect', {
          x: cx - width / 2,
          y: 160 - height,
          width,
          height,
          rx: Math.min(4, width / 4, height / 2),
          class: k,
        })
      );
    }
    if (i % interval === 0) {
      const x = create('text', { x: Math.min(cx, 830), y: 185, 'text-anchor': 'middle' });
      x.textContent = p.period.length === 10 ? p.period.slice(5).split('-').reverse().join('/') : p.period;
      col.append(x);
    }
    svg.append(col);
  });
  return svg;
}
function ui(ctx) {
  const { el } = ctx;
  function wrap(cls, ...items) {
    const x = el('div', undefined, cls);
    x.append(...items);
    return x;
  }
  function choose(label, values, value) {
    const node = el('select');
    node.setAttribute('aria-label', label);
    for (const [v, t] of values) {
      const opt = el('option', t);
      opt.value = v;
      node.append(opt);
    }
    node.value = String(value);
    return node;
  }
  function group(label, node) {
    const x = el('label', label);
    x.append(node);
    return x;
  }
  function table(columns, rows) {
    const t = el('table'),
      head = el('thead'),
      body = el('tbody'),
      r = el('tr');
    for (const key of columns) {
      const t = el('th', key);
      t.scope = 'col';
      r.append(t);
    }
    head.append(r);
    for (const row of rows) {
      const tr = el('tr');
      for (const v of row) tr.append(el('td', v));
      body.append(tr);
    }
    t.append(head, body);
    return wrap('m22-table', t);
  }
  function fold(title, ...nodes) {
    const x = el('details', undefined, 'm22-fold');
    x.append(el('summary', title), ...nodes);
    return x;
  }
  return { wrap, choose, group, table, fold };
}
async function alerts(ctx) {
  const { api, el, block, button, metrics, message } = ctx;
  const { wrap, choose, fold } = ui(ctx);
  const { items, demo } = await api('GET', 'tutor-bot/alerts');
  const examples = [];
  if (demo)
    examples.push(
      button('Thêm 3 ví dụ rủi ro', async () => {
        if (
          !confirm(
            'Ghi các lớp mẫu QZ2201–QZ2203 vào lịch sử Demo của nhóm đầu tiên đã chọn? Các mẫu sẽ được tính vào báo cáo.'
          )
        )
          return;
        const { version, settings } = await api('GET', 'tutor-bot/config');
        if (!settings.enabled || !settings.groups[0])
          throw Error('Bật Bot và chọn nhóm Demo trong Kết nối nguồn tin trước.');
        const r = await api('POST', 'tutor-bot/alerts', {
          body: { action: 'examples', version, confirm: true },
        });
        await ctx.render();
        ctx.notice('Đã lưu ' + r.inserted + ' kết quả mới. Các lớp đã có được bỏ qua.');
      })
    );
  const high = items.filter((x) => x.risk.level === 'HIGH').length;
  const list = wrap('m22-stack');
  const severity = choose(
    'Lọc theo rủi ro',
    [
      ['ALL', 'Tất cả mức'],
      ['HIGH', 'Cao'],
      ['CHECK', 'Cần kiểm tra'],
      ['LOW', 'Thấp'],
      ['UNKNOWN', 'Chưa rõ'],
    ],
    'ALL'
  );
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Tìm mã lớp';
  search.setAttribute('aria-label', 'Tìm mã lớp');
  const sort = choose(
    'Sắp xếp cảnh báo',
    [
      ['SCORE', 'Điểm cao trước'],
      ['TIME', 'Mới nhất trước'],
    ],
    'SCORE'
  );
  const result = el('small');
  result.setAttribute('aria-live', 'polite');
  const draw = () => {
    list.replaceChildren();
    const matches = items.filter(
      (x) =>
        (severity.value === 'ALL' || x.risk.level === severity.value) &&
        String(x.code ?? '').includes(search.value.trim().toUpperCase())
    );
    if (sort.value === 'SCORE') matches.sort((a, b) => (b.risk.score ?? -1) - (a.risk.score ?? -1));
    result.textContent = matches.length + ' / ' + items.length + ' kết quả';
    for (const x of matches) {
      const info = wrap(
        'm22-caption',
        el(
          'b',
          [x.code || 'Chưa có mã', subjects[x.subject] || x.subject, x.grade].filter(Boolean).join(' · ')
        ),
        el(
          'small',
          labels[x.status] + ' · ' + new Date(x.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
        )
      );
      const item = wrap('m22-row', info, riskCard(el, x.risk));
      if (x.status === 'MATCHED' && x.code) {
        const preview = el('div');
        item.append(
          button('Đăng ký nhanh', () => quick(ctx, x.id, preview)),
          preview
        );
      }
      list.append(item);
    }
    if (!matches.length)
      list.append(
        message(
          !items.length
            ? 'Chưa có lịch sử. Hãy ghi nhận lớp từ nguồn được phép để xem cảnh báo.'
            : 'Không có lớp khớp bộ lọc này.'
        )
      );
  };
  severity.onchange = sort.onchange = search.oninput = draw;
  draw();
  return [
    block(
      'Kiểm tra trước khi nhận lớp',
      metrics({
        'Lớp gần nhất': items.length,
        'Rủi ro cao': high,
        'Cần kiểm tra': items.filter((x) => x.risk.level === 'CHECK').length,
        'Chưa quét nội dung': items.filter((x) => !x.risk.scanned).length,
      }),
      message('Điểm giúp ưu tiên kiểm tra, không xác định xác suất lừa đảo. Điểm thấp vẫn cần xác minh nguồn.'),
      ...examples,
      fold(
        'Điểm được tính thế nào?',
        message(
          'Cộng điểm từng dấu hiệu, tối đa 100. Từ 25 điểm cần kiểm tra, từ 60 điểm là mức cao. Cả hai mức cần xác nhận trước khi giữ lịch. Điểm phù hợp lớp và quy tắc chặn vẫn độc lập.'
        ),
        message(
          'Đối chiếu tối đa 3.000 kết quả trong 90 ngày. So sánh đơn giá giờ với ít nhất 5 mã khác đã phù hợp, cùng môn, khối và hình thức. Khi thiếu mẫu, dùng ngưỡng tham khảo 500.000 đ/giờ hoặc 750.000 đ/buổi.'
        ),
        message(
          'Tin đăng lại có thể bổ sung cảnh báo cho mã cũ. Nhận diện có thể bỏ sót hoặc hiểu sai câu chữ. Dùng Phân tích tin để thử trước khi lưu.'
        )
      )
    ),
    block('100 kết quả mới nhất', wrap('m22-controls', severity, sort, search), result, list),
  ];
}
function save(bytes, name) {
  const blob = new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function monitor(ctx, page) {
  if (page === 'alerts') return alerts(ctx);
  const { api, el, block, button, money, message, metrics } = ctx,
    { choose, wrap, table, fold, group } = ui(ctx);
  const range = choose(
    'Khoảng thời gian',
    [7, 28, 90, 365].map((n) => [n, n + ' ngày qua']),
    28
  );
  const grain = choose(
    'Độ chia',
    [
      ['DAY', 'Ngày'],
      ['WEEK', 'Tuần'],
      ['MONTH', 'Tháng'],
    ],
    'DAY'
  );
  const output = wrap('m22-stack');
  output.setAttribute('aria-live', 'polite');
  const post = (body) => api('POST', 'tutor-bot/analytics', { body });
  const reload = async () => {
    const params = { range: Number(range.value), grain: grain.value };
    let r;
    try {
      r = await post(params);
    } catch (e) {
      if (e.status === 422) {
        output.replaceChildren(message('Quá 20.000 kết quả. Hãy chọn khoảng ngắn hơn.'));
        return;
      }
      throw e;
    }
    const file = button('Xuất Excel', async () => {
      try {
        const f = await post({ ...params, exportRevision: r.revision });
        save(f.xlsx, 'Thong-ke-' + r.window.from + '-' + r.window.range + '-ngay.xlsx');
      } catch (e) {
        if (e.status === 409) throw Error('Dữ liệu vừa thay đổi. Bấm Xem báo cáo trước khi xuất lại.');
        throw e;
      }
    });
    const top = wrap(
      'm22-caption',
      el('strong', 'Từ ' + r.window.from + ' đến trước ' + r.window.until + ' · giờ Việt Nam'),
      file
    );
    const facts = metrics({
      'Tin đã xử lý': num(r.messages),
      'Lớp theo môn': num(r.offers),
      'Phù hợp': num(r.matched),
      'Đăng ký nhanh': pct(r.applyRate),
      'Hồ sơ mới': num(r.applied),
      'Đã nhận': num(r.won),
    });
    facts.classList.add('m22-totals');
    const totals = block(
      'Hiệu quả tìm lớp',
      top,
      facts,
      message(
        num(r.review) +
          ' cần xem · ' +
          num(r.rejected) +
          ' bị loại · ' +
          pct(r.matchRate) +
          ' phù hợp. ' +
          num(r.converted) +
          ' / ' +
          num(r.matched) +
          ' lớp phù hợp đã đăng ký nhanh.'
      ),
      fold(
        'Cách đếm tin và hồ sơ',
        message(
          'Tin là số tác vụ Worker đã hoàn tất theo ngày tiếp nhận. Một tin có thể có nhiều lớp hoặc nhiều môn. Lớp là kết quả sau lọc trùng, gồm cả lớp lưu thủ công và mẫu trong Demo. Thử phân tích không làm tăng số liệu.'
        ),
        message(
          'Tỷ lệ đăng ký nhanh dùng các lớp phù hợp được ghi trong kỳ và có hồ sơ liên kết. Hồ sơ mới tính theo ngày tạo, kể cả đăng ký thủ công. Nhãn kết quả hiện tại dùng cho thống kê cả khi tạm dừng dự đoán. Chỉ kết quả rõ ràng được tính vào tỷ lệ thành công.'
        )
      )
    );
    const legend = () => wrap('m22-legend', el('span', 'Tổng số lớp'), el('span', 'Phù hợp'));
    const trend = block(
      'Xu hướng tìm lớp',
      legend(),
      wrap('m22-plot', graph(r.series, 'Lớp và lớp phù hợp theo thời gian')),
      fold(
        'Xem số liệu từng kỳ',
        message('Tuần bắt đầu từ thứ Hai. Kỳ đầu và cuối chỉ tính các ngày thuộc khoảng đã chọn.'),
        table(
          ['Đầu kỳ', 'Tin', 'Lớp', 'Phù hợp', 'Hồ sơ', 'Đã nhận', 'Không nhận', 'Sau chi'],
          r.series.map((x) => [
            x.period,
            x.messages,
            x.offers,
            x.matched,
            x.applied,
            x.won,
            x.lost,
            money(x.cash),
          ])
        )
      )
    );
    const finance = block(
      'Kết quả và thu nhập',
      metrics({
        'Thành công': pct(r.winRate),
        'Có kết quả': r.won + r.lost + ' / ' + r.applied,
        'Không nhận được': r.lost,
        'Chưa rõ': r.unknown,
      }),
      wrap(
        'm22-sums',
        wrap(
          'm22-sum',
          el('small', 'Tiềm năng 28 ngày'),
          el('strong', money(r.potential)),
          message(r.valued + ' lớp phù hợp đủ dữ liệu. Đã trừ phí, chưa trừ đi lại và chưa loại lịch trùng.')
        ),
        wrap(
          'm22-sum',
          el('small', 'Thực thu sau chi trong kỳ'),
          el('strong', money(r.net)),
          message(
            'Toàn bộ sổ tài chính. Đã thu ' +
              money(r.receipts) +
              ', hoàn ' +
              money(r.refunds) +
              ', chi ròng ' +
              money(r.expenses) +
              '.'
          )
        )
      ),
      message(
        'Mỗi lớp tiềm năng được tính riêng trong 4 tuần. Vào Tối ưu lịch để chọn tổ hợp có thể dạy. Giữ chỗ hay đánh dấu đã nhận không tạo khoản thu.'
      )
    );
    const sources = block(
      'Nguồn hiệu quả',
      message(
        'Nhóm xếp theo số lớp phù hợp. Trung tâm xếp theo tỷ lệ đã nhận trên hồ sơ đã rõ kết quả. Kiểm tra cả cỡ mẫu. Để đặt tên nhóm, vào Lịch sử Bot → Lưu nguồn tin. Có thể thêm trung tâm và tên khác tại Nguồn tin.'
      )
    );
    for (const [title, rows] of [
      ['Nhóm', r.groups],
      ['Trung tâm', r.centers],
    ]) {
      sources.append(el('h3', title));
      if (!rows.length) {
        sources.append(message('Chưa có dữ liệu gắn với ' + title.toLowerCase() + '.'));
        continue;
      }
      const draw = (arr) =>
        table(
          [title, 'Lớp', 'Phù hợp', 'Hồ sơ', 'Đã nhận / rõ', 'Thành công'],
          arr.map((x) => [
            x.name,
            x.offers,
            x.matched,
            x.applied,
            x.won + ' / ' + (x.won + x.lost),
            pct(x.winRate),
          ])
        );
      sources.append(draw(rows.slice(0, 10)));
      if (rows.length > 10) {
        const pages = Math.ceil(rows.length / 10);
        let i = 0;
        const spot = sources.lastElementChild,
          slot = wrap('m22-stack', spot),
          counter = el('span');
        const flip = (d) => {
          i = Math.min(pages - 1, Math.max(0, i + d));
          slot.replaceChildren(draw(rows.slice(i * 10, i * 10 + 10)));
          counter.textContent = i + 1 + ' / ' + pages;
        };
        sources.append(
          slot,
          wrap(
            'm22-controls',
            button('Trang trước', () => flip(-1)),
            counter,
            button('Trang sau', () => flip(1))
          )
        );
        flip(0);
      }
    }
    const hours = block(
      'Giờ ghi nhận lớp phù hợp',
      message(
        r.peak === null
          ? 'Chưa có lớp phù hợp.'
          : 'Nhiều nhất vào ' +
              hour(r.peak) +
              '–' +
              hour(r.peak + 1) +
              ' với ' +
              r.hours[r.peak].matched +
              ' lớp. Giờ này là lúc hệ thống ghi nhận lớp.'
      ),
      legend(),
      wrap(
        'm22-plot',
        graph(
          r.hours.map((x) => ({ ...x, period: hour(x.hour) })),
          'Số lớp ghi nhận theo 24 khung giờ'
        )
      ),
      fold(
        'Xem đủ 24 giờ',
        table(
          ['Giờ', 'Số lớp', 'Phù hợp'],
          r.hours.map((x) => [hour(x.hour), x.offers, x.matched])
        )
      )
    );
    output.replaceChildren(totals, trend, finance, sources, hours);
  };
  const controls = wrap(
    'm22-controls',
    group('Khoảng thời gian', range),
    group('Độ chia', grain),
    button('Xem báo cáo', reload, true)
  );
  await reload();
  return [block('Bộ lọc thống kê', controls), output];
}
