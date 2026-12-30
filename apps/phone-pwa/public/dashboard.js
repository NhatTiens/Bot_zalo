const tabs = [
  ['', 'Tin mới', 'M4 4h16v16H4z M4 14h5l1 2h4l1-2h5 M8 8h8 M8 11h5'],
  ['history', 'Lớp', 'M5 4h14v16H5z M9 8h6 M9 12h6 M9 16h3'],
  ['planning', 'Lịch & tiền', 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M13 14h3 M8 17h2'],
  ['profiles', 'Bộ lọc', 'M3 6h5m4 0h9M8 4h4v4H8z M3 12h10m4 0h4M13 10h4v4h-4z M3 18h4m4 0h10M7 16h4v4H7z'],
  ['system', 'Hệ thống', 'M3 4h18v13H3z M12 17v4 M8 21h8 M6 11h3l2-4 2 7 2-4h3'],
];
const subjects = {
  Toan: 'Toán',
  Ly: 'Vật lý',
  Hoa: 'Hóa',
  Sinh: 'Sinh',
  Van: 'Văn',
  Anh: 'Anh',
  Su: 'Sử',
  Dia: 'Địa',
  Tin: 'Tin học',
  Cpp: 'C++',
  Python: 'Python',
  DSA: 'DSA',
  SQL: 'SQL',
  PLC: 'PLC',
};
const statuses = { MATCHED: 'Phù hợp', REVIEW: 'Cần xem', REJECTED: 'Đã loại' };
const fold = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
const fmt = (d) => d.split('-').reverse().slice(0, 2).join('/');
const kinds = { LESSON: 'Lịch dạy', MAKEUP: 'Dạy bù', BUSY: 'Bận', RESERVATION: 'Giữ chỗ' };
const errors = {
  400: 'Kiểm tra dữ liệu, tên trùng, mức phí và hồ sơ đang bật. Quy tắc riêng có thể giới hạn môn, khối hoặc hình thức.',
  403: 'Thiếu quyền. Kiểm tra trên máy tính và tải lại.',
  409: 'Có thay đổi hoặc đã đạt giới hạn. Tải lại để xem dữ liệu mới.',
  422: 'Chưa thể tính từ dữ liệu hiện tại. Kiểm tra trên máy tính.',
  429: 'Đang xử lý yêu cầu khác. Hãy thử lại.',
};
const yes = (x) => (x ? 'Bật' : 'Tắt');
export async function dashboard({
  node,
  group,
  api,
  inbox,
  view,
  money,
  when,
  title,
  clock,
  schedule,
  draw,
  active,
  refresh,
}) {
  const route = location.hash.split('/')[1] ?? '',
    grants = inbox.device.grants ?? [],
    can = (k) => grants.includes(k);
  const page =
    route === 'stars'
      ? 'history'
      : route === 'income'
        ? 'planning'
        : tabs.some(([k]) => k === route)
          ? route
          : '';
  const nav = node('nav');
  nav.setAttribute('aria-label', 'Chức năng chính');
  for (const [key, label, path] of tabs) {
    const a = node('a'),
      ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg'),
      line = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    line.setAttribute('d', path);
    svg.append(line);
    a.href = '#/' + key;
    a.append(svg, node('span', label));
    if (page === key) a.setAttribute('aria-current', 'page');
    nav.append(a);
  }
  const panel = (action, more = {}) => api('panel', { action, ...more });
  const alert = node('p', null, 'alert');
  alert.hidden = true;
  alert.setAttribute('role', 'alert');
  const wrap = (cls, ...kids) => {
    const o = group('div', ...kids);
    o.className = cls;
    return o;
  };
  const link = (name, key) => {
    const a = node('a', name);
    a.href = '#/' + key;
    if (route === key) a.className = 'chosen';
    return a;
  };
  function warning(r){
    const box=node('div'),level={LOW:'Thấp',CHECK:'Cần kiểm tra',HIGH:'Cao',UNKNOWN:'Chưa rõ'}[r.level];
    box.append(node('b','Rủi ro · '+level+(r.score===null?'':' · '+r.score+'/100')));
    if(!r.scanned)box.append(node('p','Tin cũ chưa được quét nội dung.'));
    for(const item of r.reasons)box.append(node('p',item.text));
    if(r.requiresReview)box.append(node('small','Xác minh trung tâm độc lập. Không chia sẻ OTP. Tránh đặt cọc khi chưa rõ điều kiện.'));
    return box;
  }
  const field = (s, el) => {
    el.setAttribute('aria-label', s);
    return group('label', node('span', s), el);
  };
  function select(map) {
    const t = node('select');
    for (const [k, name] of Object.entries(map)) {
      const o = node('option', name);
      o.value = k;
      t.append(o);
    }
    return t;
  }
  const btn = (label, fn, cls) => {
    const b = node('button', label, cls);
    b.type = 'button';
    b.onclick = async () => {
      if (!active()) return;
      b.disabled = true;
      alert.hidden = true;
      try {
        await fn(b);
      } catch (e) {
        if (!active()) return;
        if (e.status === 401 || e.status === 403) return refresh(true);
        alert.textContent =
          errors[e.status] ?? 'Không thể xử lý. Kiểm tra kết nối và tải lại trước khi thử tiếp.';
        alert.hidden = false;
        alert.scrollIntoView({ block: 'center' });
      } finally {
        b.disabled = false;
      }
    };
    return b;
  };
  function pairs(items) {
    const dl = node('dl');
    for (const [k, v] of items) dl.append(group('div', node('dt', k), node('dd', v)));
    return dl;
  }
  const blocked = (name) =>
    group(
      'section',
      node('h2', 'Chưa cấp quyền'),
      node(
        'p',
        'Trên máy tính, mở Điện thoại → Quyền điện thoại → ' +
          name +
          ' → Lưu quyền. Sau đó tải lại trang này.'
      )
    );
  const saved = new Set(inbox.stars);
  function star(o) {
    const name = () => (saved.has(o.id) ? '★ Đã lưu' : '☆ Lưu lớp');
    const t = btn(
      name(),
      async (b) => {
        const value = !saved.has(o.id);
        await panel('star', { id: o.id, value });
        if (!active()) return;
        if (value) saved.add(o.id);
        else saved.delete(o.id);
        b.textContent = name();
        b.setAttribute('aria-pressed', String(value));
        if (route === 'stars') await refresh(true);
      },
      'star'
    );
    t.setAttribute('aria-pressed', String(saved.has(o.id)));
    return t;
  }
  const body = node('div', null, 'panel');
  if (page === '') {
    draw(inbox);
    const id = location.hash.split('/')[2],
      o = inbox.items.find((x) => x.id === id);
    if (o && !o.test) view.querySelector('article')?.append(star(o));
    if (!id)
      view
        .querySelector('h1')
        ?.after(
          wrap('quick', link('Lớp phù hợp', 'history/matched'), link('★ Đã lưu · ' + saved.size, 'stars'))
        );
    view.prepend(alert);
    view.append(nav);
    return;
  }
  view.append(alert, body, nav);
  async function listings() {
    const favorites = route === 'stars';
    body.append(
      node('h1', favorites ? 'Lớp đã lưu' : 'Lịch sử lọc'),
      wrap('quick', link('Tất cả lớp', 'history'), link('★ Đã lưu · ' + saved.size, 'stars'))
    );
    if (!favorites && !can('history')) {
      body.append(blocked('Xem lịch sử và lý do lọc'));
      return;
    }
    const search = node('input');
    search.placeholder = 'Môn, mã lớp, lý do…';
    search.type = 'search';
    const status = select({ '': 'Mọi kết quả', ...statuses }),
      mode = select({ '': 'Mọi hình thức', ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp' }),
      order = select({
        at: 'Mới nhất',
        net: 'Thực nhận cao',
        pay: 'Học phí cao',
        score: 'Điểm cao',
        ...(!favorites && can('feedback') ? { preference: 'Điểm sở thích' } : {}),
        fee: 'Phí thấp',
      });
    if (location.hash === '#/history/matched') status.value = 'MATCHED';
    const output = node('div', null, 'panel'),
      count = node('small'),
      rows = [];
    const list = () => {
      const q = fold(search.value.trim());
      const filtered = rows.filter(
        (o) =>
          (!status.value || status.value === o.status) &&
          (!mode.value || mode.value === o.mode) &&
          fold(title(o) + ' ' + (o.reasons ?? []).join(' ')).includes(q)
      );
      const k = order.value,
        asc = k === 'fee';
      if (k === 'preference') {
        const order = Object.keys(statuses);
        filtered.sort(
          (a, b) =>
            order.indexOf(a.status) - order.indexOf(b.status) ||
            (b.preference?.score ?? -1) - (a.preference?.score ?? -1)
        );
      } else
        filtered.sort((a, b) =>
          a[k] == null ? Number(b[k] != null) : b[k] == null ? -1 : asc ? a[k] - b[k] : b[k] - a[k]
        );
      output.replaceChildren();
      count.textContent =
        filtered.length +
        ' / ' +
        rows.length +
        ' lớp đã tải' +
        (favorites ? ' · Tối đa 50 mục trên thiết bị này' : '');
      if (!filtered.length)
        output.append(
          group(
            'section',
            node(
              'p',
              favorites
                ? 'Chưa có lớp đáp ứng. Nhấn ☆ Lưu lớp ở chi tiết tin hoặc lịch sử.'
                : 'Chưa có lớp đáp ứng bộ lọc.'
            )
          )
        );
      for (const o of filtered) {
        const card = group(
          'section',
          wrap('split', node('span', statuses[o.status], 'tag ' + o.status), node('small', when(o.at))),
          node('h2', title(o)),
          node('b', o.pay == null ? 'Chưa rõ học phí' : money(o.pay) + '/buổi'),
          node('p', schedule(o))
        );
        if (o.reasons?.length) card.append(node('p', o.reasons.join(' · '), 'reason'));
        const details = group(
          'details',
          node('summary', 'Chi tiết mức dạy'),
          pairs([
            ['Hình thức', { ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp' }[o.mode] ?? 'Chưa rõ'],
            ['Thực nhận', money(o.net)],
            ['Phí', o.fee == null ? 'Chưa rõ' : o.fee + '%'],
            ['Điểm', o.score ?? 'Chưa rõ'],
          ])
        );
        const notes = {
          CERTIFICATE: 'Chứng chỉ',
          TRIAL: 'Dạy thử',
          PEDAGOGY: 'Sư phạm',
          DEPOSIT: 'Kiểm tra yêu cầu đặt cọc',
          LANGUAGE: 'Song ngữ',
          GROUP: 'Học nhóm',
          EXAM: 'Luyện thi',
          EQUIPMENT: 'Thiết bị',
          SUPPORT: 'Hỗ trợ riêng',
          PREFERENCE: 'Có ưu tiên',
          CONDITION: 'Điều kiện riêng',
        };
        if (o.notes?.length) card.append(node('small', o.notes.map((x) => notes[x]).join(' · ')));
        if (o.fixedFee)
          card.append(node('small', 'Phí theo số tiền · ' + money(o.fixedFee) + ' · cần xác nhận'));
        if(o.risk&&!favorites)card.append(warning(o.risk));
        const pref = o.preference;
        if (!favorites && pref) {
          card.append(
            node(
              'b',
              pref.score === null
                ? 'Chưa đủ mẫu tương tự · ' + pref.count + '/3'
                : 'Điểm sở thích · ' + pref.score + '/100'
            )
          );
          if (pref.score !== null)
            card.append(
              node('small', 'Đã chọn muốn nhận ' + pref.liked + '/' + pref.count + ' lớp tương tự.')
            );
          if (can('feedback')) {
            const controls = wrap('columns');
            for (const [choice, label] of [
              ['LIKE', 'Muốn nhận'],
              ['SKIP', 'Bỏ qua'],
              ['UNDO', 'Gỡ đánh giá'],
            ]) {
              if (choice === 'UNDO' && !pref.choice) continue;
              const vote = btn(
                label,
                async () => {
                  if (choice === pref.choice) return;
                  await panel('feedback', { version: pref.version, id: o.id, choice });
                  if (active()) await refresh(true);
                },
                choice === pref.choice ? '' : 'outline'
              );
              vote.setAttribute('aria-pressed', String(choice === pref.choice));
              controls.append(vote);
            }
            card.append(node('small', 'Phản hồi cho AI. Không gửi tin hay nhận lớp.'), controls);
          }
        }
        if (!favorites && can('quick') && o.status === 'MATCHED' && o.code && o.quick) {
          const zone = group('details', node('summary', 'Đăng ký nhanh'));
          const style = select({ FULL: 'Đầy đủ', SHORT: 'Ngắn gọn', ASK: 'Hỏi lại điều kiện' });
          const ttl = select({ 15: '15 phút', 30: '30 phút', 60: '60 phút', 120: '120 phút' });
          ttl.value = '30';
          const preview = node('div');
          style.onchange = ttl.onchange = () => preview.replaceChildren();
          const show = async () => {
            const req = { id: o.id, style: style.value, ttl: Number(ttl.value) };
            const check = async (p) => panel('quick', { request: p });
            preview.replaceChildren();
            const data = await check({ ...req, action: 'preview' });
            if (!active() || req.style !== style.value || req.ttl !== Number(ttl.value)) return;
            const done = (d) =>
              preview.replaceChildren(
                node(
                  'b',
                  { WAITING: 'Đang chờ', CANCELLED: 'Đã hủy', EXPIRED: 'Hết hạn', ASSIGNED: 'Đã nhận' }[
                    d.status
                  ] || 'Đã ghi nhận'
                ),
                node(
                  'p',
                  'Hạn giữ lịch · ' +
                    new Date(d.until).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
                ),
                node('small', 'Quản lý hồ sơ trên máy tính.')
              );
            if (data.existing) return done(data);
            const verify=node('input');verify.type='checkbox';
            if(data.risk)preview.append(warning(data.risk));
            if(data.risk?.requiresReview&&req.style!=='ASK')preview.append(field('Tôi đã đọc cảnh báo và xác minh điều kiện nhận lớp.',verify));
            const draft = node('textarea');
            draft.rows = 6;
            draft.value = data.draft;
            const note = node(
              'small',
              'Sửa lời nhắn nếu cần, tự dán và gửi trên Zalo. Điều kiện giữ lịch theo thẻ trên.'
            );
            preview.append(
              node('b', data.offer + ' · ' + data.money + ' · phí ' + data.fee + '%'),
              node('p', data.hours),
              field('Nội dung phản hồi', draft),
              note,
              btn(
                'Sao chép',
                async () => {
                  try {
                    await navigator.clipboard.writeText(draft.value);
                    note.textContent = 'Đã sao chép. Kiểm tra đúng người nhận trước khi gửi.';
                  } catch {
                    draft.focus();
                    draft.select();
                    note.textContent = 'Chạm và giữ để sao chép thủ công.';
                  }
                },
                'outline'
              )
            );
            if (req.style !== 'ASK')
              preview.append(
                btn('Đã gửi trên Zalo · giữ lịch', async () => {
                  if(data.risk?.requiresReview&&!verify.checked)throw Error('Hãy đọc cảnh báo và xác minh điều kiện trước khi giữ lịch.');
                  if (
                    !confirm(
                      'Đã tự gửi và xác nhận điều kiện ' + data.offer + '? Giữ lịch ' + req.ttl + ' phút?'
                    )
                  )
                    return;
                  done(
                    await check({
                      ...req,
                      action: 'commit',
                      stamp: data.stamp,
                      ...(data.risk?.requiresReview?{reviewedRisk:verify.checked}:{}),
                      confirmTerms: true,
                      submittedManually: true,
                    })
                  );
                })
              );
          };
          zone.append(
            field('Mẫu phản hồi', style),
            field('Giữ lịch', ttl),
            btn('Kiểm tra lịch và tạo nháp', show),
            preview
          );
          card.append(zone);
        }
        card.append(details, star(o));
        output.append(card);
      }
    };
    let cursor = null;
    async function load() {
      const { items, next } = await (favorites ? panel('stars') : panel('history', { cursor }));
      if (!active()) return;
      rows.push(...items);
      cursor = next;
      more.hidden = !next;
      list();
    }
    const more = btn('Tải thêm lớp', load, 'outline');
    more.hidden = true;
    body.append(
      field('Tìm trong danh sách đã tải', search),
      wrap('columns', field('Kết quả', status), field('Hình thức', mode)),
      field('Sắp xếp', order),
      count,
      output,
      more
    );
    search.oninput = status.onchange = mode.onchange = order.onchange = list;
    await load();
  }
  async function plan() {
    const finance = route === 'income';
    body.append(
      node('h1', finance ? 'Thu nhập' : 'Lịch của tôi'),
      wrap('quick', link('Tuần dạy', 'planning'), link('Thu nhập', 'income'))
    );
    if (!can(finance ? 'finance' : 'planning')) {
      body.append(blocked(finance ? 'Xem tổng thu nhập' : 'Xem lịch dạy và giờ bận'));
      return;
    }
    let offset = 0,
      version = 0;
    const area = node('div', null, 'panel'),
      label = node('strong');
    const back = btn('‹', () => show(offset - 1), 'arrow'),
      next = btn('›', () => show(offset + 1), 'arrow');
    back.setAttribute('aria-label', 'Kỳ trước');
    next.setAttribute('aria-label', 'Kỳ sau');
    body.append(wrap('split', back, label, next), area);
    async function show(delta) {
      const v = ++version,
        r = await (finance ? panel('income', { offset: delta }) : panel('calendar', { week: delta }));
      if (!active() || version !== v) return;
      offset = delta;
      back.hidden = delta === (finance ? -12 : -4);
      next.hidden = delta === (finance ? 12 : 8);
      area.replaceChildren();
      if (finance) {
        label.textContent = r.period.split('-').reverse().join('/');
        area.append(
          group(
            'section',
            node('small', 'Dự kiến cả tháng'),
            node('b', money(Number(r.projectedVnd)), 'price'),
            pairs([
              ['Đã qua', money(Number(r.elapsedVnd))],
              ['Đã dạy xác nhận', money(Number(r.earnedVnd))],
              ['Ước tính đến hạn', money(Number(r.estimatedDueVnd))],
            ])
          ),
          node(
            'small',
            'Tổng hợp từ lớp đã quản lý trên máy tính. Số đến hạn chưa trừ khoản đã thu. Tin tuyển chưa nhận không tính vào thu nhập.'
          )
        );
        if (!r.complete)
          area.prepend(node('p', 'Số liệu chưa đầy đủ. Xem chi tiết trên máy tính.', 'reason'));
      } else {
        label.textContent = fmt(r.from) + ' – ' + fmt(r.to) + ' · ' + r.to.slice(0, 4);
        if (r.missing || r.more)
          area.append(node('p', 'Một phần lịch chưa hiển thị. Kiểm tra trên máy tính.', 'reason'));
        if (!r.events.length)
          area.append(
            group(
              'section',
              node('h2', 'Chưa có lịch tuần này'),
              node('p', 'Lịch hiển thị các buổi dạy, giờ bận và chỗ đã giữ theo giờ Việt Nam.')
            )
          );
        let last, card;
        for (const e of r.events.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)) {
          if (e.date !== last) {
            last = e.date;
            const day = new Date(e.date).getUTCDay();
            card = group(
              'section',
              node('h2', (day ? 'Thứ ' + (day + 1) : 'Chủ nhật') + ' · ' + fmt(e.date))
            );
            area.append(card);
          }
          const state =
            {
              TAUGHT: 'Đã dạy',
              CANCELLED: 'Đã hủy',
              ABSENT: 'Vắng',
              SKIPPED: 'Nghỉ',
              DONE: 'Đã dạy',
              COMPLETED: 'Đã xong',
              PLANNED: 'Dự kiến',
            }[e.attendance] ?? e.attendance;
          card.append(
            wrap(
              'split',
              node('b', clock(e.start) + ' – ' + clock(e.end)),
              node('span', kinds[e.kind] + (state ? ' · ' + state : ''), 'tag')
            )
          );
        }
      }
    }
    await show(0);
  }
  function check(label, on) {
    const t = node('input');
    t.type = 'checkbox';
    t.checked = on;
    const l = group('label', t, node('span', label));
    l.className = 'check';
    return [t, l];
  }
  async function profiles() {
    body.append(node('h1', 'Hồ sơ lọc'));
    if (!can('profiles')) {
      body.append(blocked('Xem hồ sơ lọc'));
      return;
    }
    const cfg = await panel('profiles'),
      edit = can('edit'),
      version = cfg.version;
    if (!active()) return;
    const ranking = select({ NET: 'Thực nhận', NEAR: 'Khoảng cách', FEE: 'Phí thấp' }),
      [enabled, label] = check('Dùng hồ sơ nâng cao', cfg.enabled);
    ranking.value = cfg.ranking;
    ranking.disabled = enabled.disabled = !edit;
    const settings = group('section', label, field('Ưu tiên xếp hạng', ranking));
    async function modify(action, params) {
      if (
        !confirm(
          action === 'drop'
            ? 'Xóa hồ sơ này cùng các mức riêng đã đặt?'
            : 'Áp dụng thay đổi cho tin mới trên máy tính?'
        )
      )
        return;
      await panel(action, { version, ...params });
      if (active()) await refresh(true);
    }
    if (edit)
      settings.append(
        btn(
          'Áp dụng xếp hạng và chế độ',
          () => modify('preferences', { ranking: ranking.value, enabled: enabled.checked }),
          'outline'
        )
      );
    body.append(
      settings,
      node(
        'small',
        edit
          ? 'Khi bật chế độ nâng cao, cần ít nhất một hồ sơ hoạt động. Vùng và quy tắc riêng được giữ nguyên.'
          : 'Chỉ xem. Quyền sửa hồ sơ được cấp trên máy tính.'
      )
    );
    const defaults = {
      name: '',
      enabled: true,
      subjects: [],
      grades: [],
      modes: ['ONLINE'],
      minSession: 0,
      minHourly: 0,
      minNet: 0,
      minMonth: 0,
      maxFee: 30,
      maxKm: 0,
    };
    function form(p, index, create) {
      const card = group(
        'details',
        node('summary', create ? '+ Tạo hồ sơ' : p.name + ' · ' + yes(p.enabled))
      );
      const controls = node('div', null, 'panel');
      card.append(controls);
      const [on, activeLabel] = check('Hồ sơ hoạt động', p.enabled);
      const name = node('input');
      name.value = p.name;
      name.maxLength = 48;
      name.required = true;
      controls.append(field('Tên hồ sơ', name), activeLabel);
      function choices(title, map, values) {
        const grid = node('div', null, 'choices'),
          boxes = [];
        for (const [k, v] of Object.entries(map)) {
          const [t, label] = check(v, values.map(String).includes(k));
          grid.append(label);
          boxes.push([k, t]);
        }
        controls.append(node('strong', title), grid);
        return () => boxes.filter(([, t]) => t.checked).map(([k]) => k);
      }
      const sub = choices('Môn dạy', subjects, p.subjects),
        modes = choices('Hình thức', { ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp' }, p.modes);
      const grades = choices(
        'Khối · bỏ trống để chọn tất cả',
        Object.fromEntries(Array.from({ length: 12 }, (_, n) => [n + 1, 'Lớp ' + (n + 1)])),
        p.grades
      );
      const numbers = {},
        grid = wrap('columns');
      for (const [k, l] of Object.entries({
        minSession: 'Tối thiểu đ/buổi',
        minHourly: 'Tối thiểu đ/giờ',
        minMonth: 'Tối thiểu đ/tháng',
        minNet: 'Thực nhận đ/buổi',
        maxFee: 'Phí tối đa (%)',
        maxKm: 'Tối đa (km)',
      })) {
        const t = node('input');
        t.type = 'number';
        t.min = 0;
        t.max = k === 'maxKm' ? 300 : k === 'maxFee' ? 100 : 1000000000;
        t.step = k === 'maxKm' ? '0.1' : '1';
        t.required = true;
        t.value = p[k];
        numbers[k] = t;
        grid.append(field(l, t));
      }
      controls.append(
        grid,
        node(
          'small',
          (p.areas ?? 0) + ' vùng · ' + (p.rates ?? 0) + ' quy tắc giá riêng. Sửa các mục này trên máy tính.'
        )
      );
      if (edit) {
        controls.append(
          btn('Lưu hồ sơ', async () => {
            if (!name.reportValidity() || Object.values(numbers).some((t) => !t.reportValidity())) return;
            if (!sub().length || !modes().length) {
              alert.textContent = 'Chọn ít nhất một môn và hình thức.';
              alert.hidden = false;
              alert.scrollIntoView();
              return;
            }
            const profile = {
              name: name.value.trim(),
              enabled: on.checked,
              subjects: sub(),
              grades: grades().map(Number),
              modes: modes(),
              ...Object.fromEntries(Object.entries(numbers).map(([k, t]) => [k, t.valueAsNumber])),
            };
            await modify('save', { index, profile });
          })
        );
        if (!create)
          controls.append(btn('Xóa hồ sơ', () => modify('drop', { index, confirm: true }), 'danger'));
      } else for (const t of controls.querySelectorAll('input')) t.disabled = true;
      return card;
    }
    cfg.profiles.forEach((p, i) => body.append(form(p, i, false)));
    if (edit && cfg.profiles.length < 8) body.append(form(defaults, cfg.profiles.length, true));
    if (!edit && !cfg.profiles.length) body.append(node('p', 'Chưa có hồ sơ nâng cao.'));
  }
  async function system() {
    const r = await panel('system');
    if (!active()) return;
    const watching = r.worker && r.bot && r.enabled && r.phase === 'WATCHING';
    const card = group(
      'section',
      node('small', 'NGUỒN TIN'),
      node('h2', watching ? 'Đang theo dõi' : !r.worker ? 'Worker đã dừng' : 'Chưa theo dõi'),
      node('p', r.selected + ' nhóm · ' + r.phase)
    );
    card.className = 'hero';
    body.append(
      node('h1', 'Hệ thống'),
      card,
      wrap(
        'counters',
        ...[
          ['Đã đọc', r.received],
          ['Phù hợp', r.matched],
          ['Trùng', r.duplicates],
        ].map(([k, v]) => group('div', node('small', k), node('b', v)))
      ),
      group(
        'section',
        pairs([
          ['Bot', yes(r.bot)],
          ['Worker', yes(r.worker)],
          ['Nhịp Worker', r.heartbeat ? when(r.heartbeat) : 'Chưa có'],
          ['Tin cuối', r.last ? when(r.last) : 'Chưa có'],
          ['Khởi động', r.managed ? 'Trình tự động' : 'Thủ công'],
          ['Tự theo dõi', r.automatic ? 'Đang bật' : r.armed ? 'Chờ lần chạy tự động' : 'Tắt'],
          ['Cảnh báo', yes(can('health'))],
          ['Lỗi xử lý', r.errors],
        ])
      ),
      node('small', 'Số liệu từ lần kết nối hiện tại. Tải lại để kiểm tra trạng thái mới nhất.')
    );
    if (r.notice || r.retryAt)
      body.append(
        node(
          'p',
          r.retryAt
            ? 'Lần kết nối lại tiếp theo lúc ' + when(r.retryAt)
            : 'Kiểm tra trên máy tính · ' + r.notice,
          'reason'
        )
      );
    if (can('pause') && r.worker)
      body.append(
        btn(
          'Dừng Worker',
          async () => {
            if (!confirm('Dừng Worker, ngắt theo dõi và hủy tự kết nối? Chỉ có thể bật lại trên máy tính.'))
              return;
            await panel('pause', { confirm: true });
            if (active()) await refresh(true);
          },
          'danger'
        )
      );
    body.append(
      node('small', 'Quyền dừng được cấp trên máy tính. Chỉ máy tính có thể bật lại Worker và chọn nhóm.')
    );
  }
  try {
    await { history: listings, planning: plan, profiles, system }[page]();
  } catch (e) {
    if (!active()) return;
    if (e.status === 401) throw e;
    alert.hidden = false;
    alert.textContent = errors[e.status] ?? 'Chưa lấy được dữ liệu. Kiểm tra máy tính và tải lại.';
  }
}
