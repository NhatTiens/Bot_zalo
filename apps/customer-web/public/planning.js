import { quick } from './desk.js';
import { atlas } from './atlas.js';
const path = 'tutor-bot/planner';
const subject = {
  Toan: 'Toán',
  Anh: 'Tiếng Anh',
  Van: 'Văn',
  Ly: 'Vật lý',
  Hoa: 'Hóa học',
  Sinh: 'Sinh học',
  Dia: 'Địa lý',
  Su: 'Lịch sử',
  Tin: 'Tin học',
};
const area = (x) => (x.mode === 'ONLINE' ? 'Trực tuyến' : x.area || 'Chưa rõ địa điểm');
const title = (x) => [x.code, '·', subject[x.subject] || x.subject, x.grade].filter(Boolean).join(' ');
const explain = {
  DISABLED: 'Chưa bật dự đoán',
  TOO_FEW: 'Chưa có đủ 8 kết quả',
  NO_NEIGHBORS: 'Cần 5 lớp tương tự',
  UNAVAILABLE: 'Thiếu thông tin',
};
const missing = {
  PROFILE_LIMIT: 'Vượt khoảng cách hoặc dưới thực nhận tối thiểu của hồ sơ',
  UNAVAILABLE: 'Nguồn thay đổi hoặc đã có hồ sơ',
  RECHECK: 'Kiểm tra lại lịch, phí hoặc bộ lọc',
  MISSING_CALENDAR: 'Chưa đủ lịch 28 ngày',
  MISSING_ROUTE: 'Chưa có đủ tuyến đi và về',
  TRANSFER: 'Không đủ thời gian di chuyển hoặc thiếu vị trí lớp liền kề',
  OVERLAP: 'Trùng giờ hoặc thiếu khoảng nghỉ',
  ALTERNATIVE: 'Cùng tin tuyển',
  UNPROFITABLE: 'Thực nhận không dương',
  NO_FORECAST: 'Chưa đủ mẫu dự đoán',
  TIME_LIMIT: 'Vượt số giờ',
  CLASS_LIMIT: 'Đã đủ số lớp',
  LOWER_VALUE: 'Phương án khác tốt hơn',
};
const time = (n) => Math.floor(n / 60) + ' giờ ' + (n % 60) + ' phút';
export async function planningView(ctx, page) {
  const { api, el, button, notice, render, block, message, money, metrics, clock } = ctx;
  const state = await api('GET', path);
  const make = (tag, cls, ...children) => {
    const node = el(tag, undefined, cls);
    node.append(...children);
    return node;
  };
  const line = (...children) => make('div', 'p20-line', ...children);
  const grid = (...children) => make('div', 'p20-grid', ...children);
  const label = (name, field) => {
    field.setAttribute('aria-label', name);
    return make('label', 'p20-field', el('span', name), field);
  };
  const field = (value, type = 'text', step = '1') => {
    const x = el('input');
    x.type = type;
    if (type === 'number') x.step = step;
    x.value = String(value);
    return x;
  };
  const select = (rows, value) => {
    const x = el('select');
    for (const [id, t] of rows) x.add(new Option(t, id));
    if (value !== undefined) x.value = value;
    return x;
  };
  const tag = (t) => el('span', t, 'p20-tag');
  const section = (...children) => make('div', 'p20-item', ...children);
  const post = async (data) => {
    try {
      return await api('POST', path, { body: { ...data, version: state.version } });
    } catch (e) {
      if (e.status === 409)
        throw Error('Dữ liệu hoặc bộ lọc vừa đổi. Bấm Tải lại để kiểm tra phiên bản mới.');
      if (e.status === 400) throw Error('Kiểm tra các trường, giới hạn và điểm đi, điểm đến.');
      if (e.status === 429) throw Error('Đang giới hạn lượt tra. Chờ một lúc rồi thử lại.');
      throw e;
    }
  };
  const save = async (data, text) => {
    await post(data);
    await render();
    notice(text);
  };
  const timetable = (x) =>
    Array.isArray(x.schedule)
      ? x.schedule
          .map(
            (s) =>
              (s.weekday === 7 ? 'CN' : 'T' + (s.weekday + 1)) + ' ' + clock(s.start) + '–' + clock(s.end)
          )
          .join(' · ')
      : 'Chưa có lịch';
  const tools = { ...ctx, make, line, grid, label, field, select, tag, section, post, save };
  if (page === 'map') return atlas(state, tools);
  const { enabled, training, available, records } = state;
  const chance = (x) => (x.percent === null ? explain[x.reason] : x.percent + '% ước tính');
  if (page === 'chance') {
    const head = block(
      'Kết quả đăng ký',
      metrics({
        'Mẫu đã xác nhận': training.count,
        'Đã nhận': training.won,
        'Không nhận được': training.count - training.won,
        'Lớp để xem': available.length,
      }),
      message(
        'Chỉ học tại máy từ hồ sơ đăng ký nhanh đã có kết quả. Hết hạn hoặc hủy giữ lịch không tự tính là bị từ chối.'
      ),
      line(
        button(
          enabled ? 'Tạm dừng dự đoán' : 'Bật dự đoán',
          () =>
            save(
              { action: 'learning', enabled: !enabled },
              enabled ? 'Đã tạm dừng học.' : 'Đã bật dự đoán cho hồ sơ này.'
            ),
          true
        ),
        button('Xóa nhãn đã ghi', async () => {
          if (
            confirm(
              'Xóa các đánh dấu thủ công và tắt dự đoán? Hồ sơ đã nhận vẫn còn và được dùng lại nếu bật học.'
            )
          )
            await save({ action: 'forget', confirm: true }, 'Đã xóa nhãn và tắt dự đoán.');
        })
      )
    );
    if (state.demo && state.illustration) {
      const x = state.illustration;
      head.append(
        make(
          'details',
          'p20-help',
          el('summary', 'Thử dự đoán với 10 hồ sơ giả lập'),
          section(
            line(el('strong', 'Toán 11 · Trực tuyến · 380.000 đ/buổi'), tag(chance(x))),
            message(
              'Ví dụ riêng biệt có ' +
                x.won +
                '/' +
                x.count +
                ' lớp nhận được. Khoảng tham khảo ' +
                x.low +
                '–' +
                x.high +
                '%. Kết quả này không dùng cho lịch thật hay thêm vào dữ liệu của bạn.'
            )
          )
        )
      );
    }
    const method = make(
      'details',
      'p20-help',
      el('summary', 'Cách tính và giới hạn'),
      message(
        'Cần ít nhất 8 kết quả đã xác nhận và 5 lớp tương tự cùng môn, cùng hình thức. Mô hình tìm tối đa 24 lớp gần nhất về khối, thù lao, phí, lịch học và trung tâm. Mẫu càng gần có trọng lượng càng cao. Khoảng tham khảo 95% theo tỷ lệ nhận trong nhóm, chưa hiệu chỉnh trên dữ liệu độc lập. Mẫu có thể lệch vì chỉ gồm lớp bạn đã đăng ký.'
      )
    );
    const list = block('Cơ hội theo từng lớp', method);
    if (!available.length)
      list.append(
        message('Chưa có lớp phù hợp chưa đăng ký. Có thể thử thêm lớp tại Tối ưu lịch trong Demo.')
      );
    for (const row of available) {
      const x = row.chance;
      const item = section(
        line(el('strong', title(row)), tag(chance(x))),
        message(area(row) + ' · ' + timetable(row))
      );
      if (x.percent !== null) {
        const m = el('meter');
        m.max = 100;
        m.value = x.percent;
        m.setAttribute('aria-label', 'Ước tính ' + x.percent + '%');
        item.append(
          m,
          message(
            x.won + '/' + x.count + ' lớp tương tự đã nhận · khoảng tham khảo ' + x.low + '–' + x.high + '%'
          )
        );
      }
      list.append(item);
    }
    const log = block(
      'Ghi kết quả đã biết',
      message(
        'Đánh dấu chỉ dành cho mô hình. Việc tạo lớp, nhả lịch hoặc ghi nhận thanh toán vẫn thực hiện ở chức năng tương ứng.'
      )
    );
    if (!records.length) log.append(message('Chưa có hồ sơ từ Đăng ký nhanh.'));
    const statuses = {
      CANCELLED: 'Đã hủy',
      WAITING: 'Đang chờ',
      EXPIRED: 'Hết hạn giữ',
      ASSIGNED: 'Đã được giao',
      FEE_PAID: 'Đã trả phí',
    };
    for (const r of records) {
      const action = line(
        el('strong', title(r)),
        tag(r.value === null ? 'Chưa đánh dấu' : r.value ? 'Đã nhận' : 'Không nhận được')
      );
      const status = message(statuses[r.status] || r.status);
      const buttons = line();
      if (enabled && !r.fixed)
        for (const [value, text] of [
          ['WON', 'Đã nhận lớp'],
          ['LOST', 'Không nhận được'],
          ['UNDO', 'Bỏ đánh dấu'],
        ]) {
          if (value === 'UNDO' && r.value === null) continue;
          buttons.append(
            button(text, async () => {
              if (confirm('Xác nhận kết quả của ' + r.code + ' — ' + text + '?'))
                await save({ action: 'outcome', id: r.id, value, confirm: true }, 'Đã cập nhật mẫu học.');
            })
          );
        }
      log.append(section(action, status, buttons));
    }
    return [head, log, list];
  }
  const cards = [];
  const objective = select([
    ['NET', 'Thực nhận cao nhất'],
    ['TIME', 'Ít giờ nhất để đạt mục tiêu'],
    ['EXPECTED', 'Thực nhận kỳ vọng theo AI'],
  ]);
  const count = field(3, 'number'),
    cap = field(15, 'number'),
    cost = field(state.costKm, 'number'),
    target = field(4000000, 'number');
  const form = grid(
    label('Mục tiêu', objective),
    label('Tối đa lớp mới', count),
    label('Giờ mới mỗi tuần', cap),
    label('Chi phí mỗi km (đ)', cost),
    label('Mục tiêu thực nhận 28 ngày (đ)', target)
  );
  const settings = block(
    'Kế hoạch 4 tuần',
    tag(state.from + ' đến hết ' + new Date(Date.parse(state.until) - 86400000).toISOString().slice(0, 10)),
    form,
    message(
      'Giới hạn giờ mới gồm dạy và đi lại. Mức phí được tính trên học phí 28 ngày. Chi phí và thời gian đi lại dự trù khứ hồi từng buổi. Mục tiêu tiền chỉ dùng ở chế độ ít giờ nhất.'
    )
  );
  const results = el('div', undefined, 'p20-results');
  const summary = el('strong');
  const invalidate = () => {
    results.replaceChildren();
    summary.textContent = cards.filter((c) => c.check.checked).length + ' / 12 lớp được chọn';
  };
  form.addEventListener('input', invalidate);
  const rows = el('div', undefined, 'p20-offers');
  for (const x of available) {
    const check = el('input');
    check.type = 'checkbox';
    check.checked = cards.length < 12;
    const head = line(el('strong', title(x)), tag(area(x)));
    const sub = message(
      timetable(x) +
        ' · ' +
        money(x.rate) +
        (x.unit === 'SESSION' ? '/buổi' : x.unit === 'HOUR' ? '/giờ' : '') +
        ' · ' +
        chance(x.chance)
    );
    check.addEventListener('change', () => {
      if (cards.filter((c) => c.check.checked).length > 12) {
        check.checked = false;
        notice('Chọn tối đa 12 lớp.', true);
      }
      invalidate();
    });
    rows.append(
      make(
        'label',
        'p20-select',
        check,
        make(
          'div',
          'p20-info',
          head,
          sub,
          el(
            'small',
            'Ghi nhận lúc ' + new Date(x.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
          )
        )
      )
    );
    cards.push({ check, x });
  }
  const choose = block(
    'Danh sách xem xét',
    message(
      'Từ 80 lớp phù hợp gần nhất. Kiểm tra tin còn tuyển trước khi đăng ký. Có thể loại bớt lớp cũ hoặc lớp không muốn dạy.'
    )
  );
  if (state.demo)
    choose.append(
      button('Thêm 3 lớp Demo', async () => {
        if (!confirm('Ghi 3 tin mẫu vào lịch sử Demo để thử tối ưu? Không tạo hồ sơ đăng ký.')) return;
        const { settings: s } = await api('GET', 'tutor-bot/config');
        if (!s.groups[0]) throw Error('Chọn một nhóm Demo trong Kết nối nguồn tin trước.');
        await post({ action: 'demo', confirm: true });
        await render();
        notice('Đã phân tích 3 lớp mẫu. Xem Lịch sử Bot nếu bộ lọc loại lớp.');
      })
    );
  if (!cards.length) choose.append(message('Chưa có lớp phù hợp để xếp lịch.'));
  const optimize = async () => {
    results.replaceChildren();
    const ids = cards.filter((c) => c.check.checked).map((c) => c.x.id);
    if (!ids.length) throw Error('Chọn ít nhất một lớp.');
    const r = await post({
      action: 'optimize',
      ids,
      objective: objective.value,
      maxClasses: +count.value,
      weekHours: +cap.value,
      costKm: +cost.value,
      target: +target.value,
    });
    const v = r.result;
    const head = block(
      'Đề xuất của bạn',
      metrics({
        'Thực nhận 28 ngày': money(v.net),
        'Học phí': money(v.gross),
        'Phí nhận lớp': money(v.fee),
        'Đi lại': money(v.travel),
        'Giờ mới mỗi tuần': time(v.weekMinutes),
        'Số buổi': v.sessions,
      }),
      message(
        v.ids.length +
          ' lớp · ' +
          v.tested +
          ' tổ hợp khả thi. ' +
          (v.expected !== null && v.ids.length ? 'Kỳ vọng theo AI ' + money(v.expected) + '. ' : '') +
          'Chưa thay đổi lịch hay gửi tin.'
      )
    );
    if (v.reached === false)
      head.append(
        message('Chưa đạt mục tiêu tiền. Đang hiển thị phương án thực nhận cao nhất trong giới hạn.')
      );
    const selected = r.items.filter((o) => v.ids.includes(o.id));
    const agenda = make('div', 'p20-week');
    for (let day = 1; day <= 7; day++) {
      const cells = selected
        .flatMap((x) => x.schedule.filter((s) => s.weekday === day).map((s) => ({ ...s, offer: x.offer })))
        .sort((a, b) => a.start - b.start);
      const col = make('div', 'p20-day', el('strong', day === 7 ? 'CN' : 'T' + (day + 1)));
      for (const c of cells)
        col.append(
          make(
            'div',
            'p20-slot',
            el('b', c.offer.split(' ')[0]),
            el('span', clock(c.start) + '–' + clock(c.end))
          )
        );
      if (!cells.length) col.append(message('—'));
      agenda.append(col);
    }
    if (selected.length) head.append(agenda);
    for (const x of selected) {
      const box = el('div'),
        note = x.route.km
          ? ' · ' + x.route.km + ' km · ' + x.route.minutes + ' phút khứ hồi mỗi buổi'
          : ' · Trực tuyến';
      head.append(
        section(
          line(el('strong', x.offer), tag(money(x.net))),
          message(timetable(x) + note),
          message('Sau phí và chi phí đi lại · ' + money(x.hourly) + '/giờ thực tế dự trù'),
          button('Đăng ký nhanh', () => quick(ctx, x.id, box)),
          box
        )
      );
    }
    const skipped = [...r.skipped, ...v.omissions];
    results.append(head);
    if (skipped.length)
      results.append(
        block(
          'Vì sao chưa chọn',
          ...skipped.map((x) =>
            section(
              line(
                el('strong', title(available.find((a) => a.id === x.id))),
                message((missing[x.reason] || x.reason) + (x.other ? ' · ' + x.other : ''))
              )
            )
          )
        )
      );
    results.scrollIntoView({ block: 'start' });
  };
  invalidate();
  if (cards.length)
    choose.append(
      rows,
      line(
        summary,
        button('Bỏ chọn hết', () => {
          for (const c of cards) c.check.checked = false;
          invalidate();
        }),
        button('Tính phương án', optimize, true)
      )
    );
  return [settings, choose, results];
}
