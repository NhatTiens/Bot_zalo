import { advancedDefaults, exampleSettings, minimums, newProfile } from './advanced-sample.js';

const subjects = {
  Toan: 'Toán',
  Ly: 'Vật lý',
  Hoa: 'Hóa học',
  Anh: 'Tiếng Anh',
  Van: 'Ngữ văn',
  Sinh: 'Sinh học',
  Su: 'Lịch sử',
  Dia: 'Địa lý',
  Tin: 'Tin học',
  Python: 'Python',
  Cpp: 'C++',
  DSA: 'DSA',
  SQL: 'SQL',
  PLC: 'PLC',
};
const modes = { ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp' };
const clone = (x) => JSON.parse(JSON.stringify(x));
const grades = Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]);
const normalized = (s) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/\bq\.?\s*(\d+)/g, 'quan $1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const minimumLabels = {
  minSession: 'Gộp / buổi (đ)',
  minHourly: 'Gộp / giờ (đ)',
  minMonth: 'Gộp / tháng (đ)',
  minNet: 'Thực nhận / buổi (đ)',
};
function validate(a) {
  const unique = (xs, key, text) => {
    if (new Set(xs.map(key)).size !== xs.length) throw Error(text);
  };
  if (a.enabled && !a.profiles.some((p) => p.enabled))
    throw Error('Hãy bật ít nhất một hồ sơ hoặc tắt bộ lọc nâng cao.');
  unique(a.profiles, (p) => p.name.trim().toLowerCase(), 'Tên hồ sơ bị trùng.');
  unique(a.zones, (z) => normalized(z.name), 'Mỗi khu vực chỉ được khai báo một lần.');
  unique(a.routes, (r) => JSON.stringify([r.from, r.to].sort()), 'Tuyến đường hai chiều bị trùng.');
  unique(
    a.sources,
    (s) => s.kind + '|' + (s.kind === 'CENTER' ? normalized(s.value) : s.value),
    'Một nguồn chỉ được gán một chính sách.'
  );
  if (a.zones.some((z) => !normalized(z.name))) throw Error('Nhập tên khu vực ở mục Di chuyển.');
  if (a.sources.some((s) => (s.kind === 'CENTER' ? normalized(s.value).length < 2 : !s.value.trim())))
    throw Error('Kiểm tra tên trung tâm hoặc mã nguồn.');
  for (const p of a.profiles) {
    if (!p.name.trim() || !p.subjects.length || !p.modes.length)
      throw Error('Mỗi hồ sơ phải có tên, môn và hình thức dạy.');
    unique(p.rates, (r) => [r.subject, r.grade, r.mode].join('|'), 'Ngưỡng trùng trong hồ sơ ' + p.name + '.');
    for (const r of p.rates) {
      if (r.subject === '*' && !r.grade && r.mode === '*')
        throw Error('Hãy chọn môn, khối hoặc hình thức cho ngưỡng riêng của ' + p.name + '.');
      if (
        (r.subject !== '*' && !p.subjects.includes(r.subject)) ||
        (r.grade && p.grades.length && !p.grades.includes(r.grade)) ||
        (r.mode !== '*' && !p.modes.includes(r.mode))
      )
        throw Error('Có ngưỡng riêng nằm ngoài phạm vi của ' + p.name + '.');
    }
  }
  const visit = (o) =>
    Object.values(o).forEach((v) => {
      if (v && typeof v === 'object') visit(v);
      else if (typeof v === 'number' && !Number.isFinite(v))
        throw Error('Cần nhập đủ các trường số. Dùng 0 để bỏ ngưỡng.');
    });
  visit(a);
}
export async function profileView({ api, el, button, block, message, notice, render }) {
  const cfg = await api('GET', 'tutor-bot/config'),
    base = cfg.settings;
  const original = base.advanced ?? advancedDefaults();
  let a = clone(original),
    tab = 'profiles',
    index = 0,
    dirty = false;
  const card = block('Bộ lọc nâng cao'),
    body = el('div', undefined, 'ap-body'),
    bar = el('div', undefined, 'ap-bar');
  card.classList.add('ap');
  const badge = el('span', undefined, 'ap-badge'),
    state = el('span', undefined, 'ap-dirty');
  const tools = el('div', undefined, 'ap-actions');
  const tabs = el('div', undefined, 'tx-tabs');
  const panel = el('div', undefined, 'ap-panel');
  const modesFor = () => a.zones.map((z) => [z.name, z.name]);
  const drawState = () => {
    badge.textContent = a.enabled
      ? 'Đang chọn ' + a.profiles.filter((p) => p.enabled).length + ' hồ sơ'
      : 'Dùng bộ lọc cơ bản';
    badge.dataset.on = String(a.enabled);
    state.textContent = dirty ? 'Chưa lưu' : 'Đã đồng bộ';
    state.dataset.dirty = String(dirty);
  };
  const edit = () => {
    dirty = true;
    drawState();
  };
  const action = (title, f, cls) => {
    const b = el('button', title, cls);
    b.type = 'button';
    b.addEventListener('click', () => {
      try {
        f();
      } catch (e) {
        notice(e.message, true);
      }
    });
    return b;
  };
  const group = (...items) => {
    const row = el('div', undefined, 'ap-grid');
    row.append(...items);
    return row;
  };
  const row = (...items) => {
    const r = el('div', undefined, 'ap-actions');
    r.append(...items);
    return r;
  };
  const field = (title, o, key, opts = {}) => {
    const label = el('label', title),
      choices = opts.choices,
      kind = choices ? 'select' : opts.type || 'number';
    const x = el(choices ? 'select' : 'input');
    x.name = key;
    if (choices) {
      for (const [value, label] of choices) {
        const opt = el('option', label);
        opt.value = String(value);
        x.append(opt);
      }
    } else if (kind === 'number') {
      x.type = 'number';
      x.min = String(opts.min ?? 0);
      x.max = String(opts.max ?? 1000000000);
      x.step = String(opts.step ?? 1);
    } else {
      x.type = 'text';
      x.maxLength = opts.max ?? 48;
      x.placeholder = opts.placeholder ?? '';
    }
    x.value = o[key] ?? '';
    if (opts.locked) x.readOnly = true;
    x.addEventListener(choices ? 'change' : 'input', () => {
      o[key] = choices
        ? choices.find(([v]) => String(v) === x.value)?.[0]
        : kind === 'number'
          ? x.valueAsNumber
          : x.value;
      edit();
      if (opts.refresh) opts.refresh();
    });
    label.append(x);
    return label;
  };
  const tick = (title, o, key, refresh) => {
    const l = el('label', undefined, 'ap-tick'),
      x = el('input');
    x.type = 'checkbox';
    x.name = key;
    x.checked = o[key];
    x.onchange = () => {
      o[key] = x.checked;
      edit();
      refresh?.();
    };
    l.append(x, el('span', title));
    return l;
  };
  const pick = (title, o, key, options, refresh = false) => {
    const d = el('fieldset', undefined, 'ap-pick');
    d.append(el('legend', title));
    for (const [value, t] of options) {
      const l = el('label'),
        x = el('input');
      x.type = 'checkbox';
      x.name = key;
      x.value = value;
      x.checked = o[key].includes(value);
      x.onchange = () => {
        o[key] = x.checked ? [...o[key], value] : o[key].filter((y) => y !== value);
        edit();
        if (refresh) draw();
      };
      l.append(x, el('span', t));
      d.append(l);
    }
    return d;
  };
  const add = (name, arr, max, fn) =>
    action(name, () => {
      if (arr.length >= max) throw Error('Tối đa ' + max + ' mục.');
      fn();
      edit();
      draw();
    });
  const drop = (arr, i, word, after) =>
    action(
      'Xóa ' + word,
      () => {
        if (!confirm('Xóa ' + word + ' khỏi bản đang chỉnh sửa?')) return;
        after?.();
        arr.splice(i, 1);
        edit();
        draw();
      },
      'ap-remove'
    );
  const floors = (o) => group(...Object.entries(minimumLabels).map(([k, title]) => field(title, o, k)));
  const section = (title, hint) => {
    const d = el('section', undefined, 'ap-section');
    d.append(el('h3', title));
    if (hint) d.append(message(hint));
    panel.append(d);
    return d;
  };
  function profiles() {
    const top = section(
      'Hồ sơ nhận lớp',
      'Mỗi tin được so với tất cả hồ sơ đang bật. Một lớp chỉ tạo một kết quả cho mỗi môn.'
    );
    const selectors = row();
    const insert = (p) => {
      a.profiles.push(p);
      index = a.profiles.length - 1;
    };
    a.profiles.forEach((p, i) => {
      const b = action((p.enabled ? '● ' : '○ ') + p.name, () => {
        index = i;
        draw();
      });
      b.setAttribute('aria-pressed', String(index === i));
      selectors.append(b);
    });
    selectors.append(
      add('+ Thêm hồ sơ', a.profiles, 8, () => insert(newProfile('Hồ sơ ' + (a.profiles.length + 1), base)))
    );
    top.append(selectors);
    const p = a.profiles[index];
    if (!p) {
      top.append(message('Thêm một hồ sơ hoặc dùng mẫu hai hồ sơ để thử phân loại trên trang Phân tích tin.'));
      return;
    }
    const name = field('Tên hồ sơ', p, 'name', { type: 'text' });
    name.querySelector('input').onchange = () => {
      selectors.children[index].textContent = (p.enabled ? '● ' : '○ ') + p.name;
    };
    top.append(
      group(name, tick('Sử dụng hồ sơ này', p, 'enabled', draw)),
      pick('Môn dạy', p, 'subjects', Object.entries(subjects)),
      pick('Khối lớp · bỏ trống để xét tất cả', p, 'grades', grades),
      pick('Hình thức', p, 'modes', Object.entries(modes), true)
    );
    if (p.modes.includes('OFFLINE')) {
      if (a.zones.length)
        top.append(pick('Khu vực · bỏ trống để xét tất cả vùng đã khai báo', p, 'areas', modesFor()));
      else
        top.append(
          message('Khai báo khu vực ở mục Di chuyển để tính khoảng cách. Lớp chưa rõ khu vực sẽ cần kiểm tra.')
        );
    }
    const pay = section(
      'Ngưỡng chung của hồ sơ',
      'Nhập số tiền bằng đồng. 0 bỏ giới hạn tiền hoặc khoảng cách. Phí tối đa 0% chỉ nhận lớp miễn phí.'
    );
    pay.append(
      floors(p),
      group(
        field('Phí tối đa (%)', p, 'maxFee', { max: 100 }),
        field('Tối đa một chiều (km)', p, 'maxKm', { max: 300, step: 0.1 })
      )
    );
    const rates = section(
      'Ngưỡng riêng theo môn, khối hoặc hình thức',
      'Nếu nhiều ngưỡng cùng áp dụng, hệ thống chọn số cao nhất ở từng cột.'
    );
    p.rates.forEach((r, i) => {
      const item = el('div', undefined, 'ap-item');
      item.append(
        group(
          field('Môn', r, 'subject', { choices: [['*', 'Mọi môn'], ...Object.entries(subjects)] }),
          field('Khối', r, 'grade', { choices: [[0, 'Mọi khối'], ...grades] }),
          field('Hình thức', r, 'mode', { choices: [['*', 'Cả hai'], ...Object.entries(modes)] })
        ),
        floors(r),
        drop(p.rates, i, 'ngưỡng')
      );
      rates.append(item);
    });
    rates.append(
      add('+ Thêm ngưỡng', p.rates, 32, () =>
        p.rates.push({ subject: p.subjects[0] || '*', grade: 0, mode: '*', ...minimums() })
      )
    );
    panel.append(
      row(
        add('Nhân bản hồ sơ', a.profiles, 8, () =>
          insert({ ...clone(p), name: p.name.slice(0, 36) + ' (bản sao)' })
        ),
        drop(a.profiles, index, 'hồ sơ', () => {
          index = 0;
        })
      )
    );
  }
  function travel() {
    const costs = section(
      'Chi phí và thời gian',
      'Khoảng nghỉ cần thiết là số lớn hơn giữa khoảng nghỉ trong lịch và thời gian đi cộng phút dự phòng. Mọi quãng đường đều do bạn khai báo.'
    );
    costs.append(
      group(
        field('Chi phí (đ/km)', a, 'costKm', { max: 100000 }),
        field('Dự phòng (phút)', a, 'rest', { max: 180 })
      )
    );
    const zones = section(
      'Từ nhà đến khu vực',
      'Dùng tên quận hoặc địa danh xuất hiện trong tin. Chỉ nhập một chiều. Khi tính thu nhập, hệ thống tính chi phí cả hai chiều.'
    );
    const used = (z) =>
      a.places.some((x) => x.zone === z.name) ||
      a.profiles.some((p) => p.areas.includes(z.name)) ||
      a.routes.some((x) => x.from === z.name || x.to === z.name);
    a.zones.forEach((z, i) => {
      const locked = used(z);
      const d = group(
        field('Khu vực', z, 'name', { type: 'text', locked, placeholder: 'Quận 10' }),
        field('Số km', z, 'km', { step: 0.1, max: 300 }),
        field('Số phút', z, 'minutes', { min: 1, max: 180 })
      );
      d.append(locked ? message('Gỡ các liên kết trước khi đổi tên hoặc xóa.') : drop(a.zones, i, 'vùng'));
      zones.append(d);
    });
    zones.append(add('+ Thêm khu vực', a.zones, 40, () => a.zones.push({ name: '', km: 0, minutes: 15 })));
    const routes = section(
      'Giữa hai khu vực',
      'Tuyến khai báo dùng cho cả hai chiều. Khi thiếu tuyến giữa hai lớp, hệ thống ước tính đường đi qua nhà. Có thể thêm tuyến trong cùng khu vực.'
    );
    a.routes.forEach((r, i) =>
      routes.append(
        group(
          field('Từ', r, 'from', { choices: modesFor() }),
          field('Đến', r, 'to', { choices: modesFor() }),
          field('Số phút', r, 'minutes', { min: 1, max: 360 }),
          drop(a.routes, i, 'tuyến')
        )
      )
    );
    routes.append(
      add('+ Thêm tuyến', a.routes, 80, () => {
        if (!a.zones.length || a.zones.some((z) => !z.name.trim()))
          throw Error('Nhập tên khu vực trước khi thêm tuyến.');
        a.routes.push({ from: a.zones[0].name, to: a.zones.at(-1).name, minutes: 20 });
      })
    );
    const places = section(
      'Vị trí lớp đang dạy',
      'Gán nơi dạy để hệ thống so thời gian giữa hai buổi liền kề. Lịch bận được tính từ nhà. Lớp chưa gán vị trí có thể cần xem lại.'
    );
    if (!classes.length) places.append(message('Chưa có lớp học để gán vị trí.'));
    for (const c of classes) {
      const selected = a.places.find((p) => p.classId === c.id);
      const proxy = { place: selected ? (selected.zone ?? '@home') : '' };
      places.append(
        field(c.name, proxy, 'place', {
          choices: [['', 'Chưa gán'], ['@home', 'Trực tuyến tại nhà'], ...modesFor()],
          refresh: () => {
            a.places = a.places.filter((x) => x.classId !== c.id);
            if (proxy.place)
              a.places.push({ classId: c.id, zone: proxy.place === '@home' ? null : proxy.place });
            draw();
          },
        })
      );
    }
  }
  function sources() {
    const d = section(
      'Nguồn ưu tiên và cần tránh',
      'Nguồn cần tránh luôn được loại trước khi thông báo. Nguồn ưu tiên chỉ được xếp trước khi trạng thái và điểm bằng nhau. Quyền theo dõi nhóm vẫn do mục Kết nối nguồn tin quyết định.'
    );
    d.append(
      message(
        'Tên trung tâm được nhận qua dòng “Trung tâm: Sao Mai” hoặc “TTGS: Sao Mai”. Với nhóm cá nhân, chọn nhóm đã theo dõi. Không nhập số điện thoại.'
      )
    );
    a.sources.forEach((s, i) => {
      const choices = base.groups.map((key, i) => [
        key,
        names.get(key) ?? 'Nhóm ' + (i + 1) + ' · ' + key.slice(-8),
      ]);
      if (!base.groups.includes(s.value) && s.kind === 'GROUP' && s.value)
        choices.push([s.value, 'Nhóm cũ · ' + s.value.slice(-8)]);
      const kind = field('Loại nguồn', s, 'kind', {
        choices: [
          ['CENTER', 'Trung tâm'],
          ['GROUP', 'Nhóm'],
          ['SENDER', 'Mã người đăng'],
        ],
        refresh: () => {
          s.value = s.kind === 'GROUP' ? (base.groups[0] ?? '') : '';
          draw();
        },
      });
      d.append(
        group(
          kind,
          s.kind === 'GROUP'
            ? field('Nhóm đã chọn', s, 'value', { choices })
            : field(s.kind === 'CENTER' ? 'Tên trung tâm' : 'Mã đã ẩn danh', s, 'value', {
                type: 'text',
                max: s.kind === 'CENTER' ? 70 : 100,
              }),
          field('Xử lý', s, 'policy', {
            choices: [
              ['PREFER', 'Ưu tiên'],
              ['BLOCK', 'Loại'],
            ],
          }),
          drop(a.sources, i, 'nguồn')
        )
      );
    });
    d.append(
      add('+ Thêm nguồn', a.sources, 100, () => a.sources.push({ kind: 'CENTER', value: '', policy: 'PREFER' }))
    );
  }
  let classes = [],
    loaded = false,
    names = new Map();
  async function switchTab(key) {
    if (key === 'travel' && !loaded) {
      let cursor = null;
      const all = [];
      do {
        const j = await api('GET', 'classes', { query: { limit: 100, cursor } });
        all.push(...j.items);
        cursor = j.nextCursor;
      } while (cursor && all.length < 500);
      classes = all.filter((c) => c.status !== 'ENDED' || a.places.some((p) => p.classId === c.id));
      loaded = true;
    }
    if (key === 'sources' && base.groups.some((k) => k.startsWith('pq:'))) {
      const status = await api('GET', 'integrations/zalo/personal').catch((e) => {
        if (e.status !== 404) throw e;
        return null;
      });
      names = new Map(
        (status?.items ?? []).filter((x) => base.groups.includes(x.key)).map((x) => [x.key, x.name])
      );
    }
    tab = key;
    draw();
  }
  function draw() {
    tabs.replaceChildren();
    for (const [key, label] of [
      ['profiles', 'Hồ sơ'],
      ['travel', 'Di chuyển'],
      ['sources', 'Nguồn tin'],
    ]) {
      const b = button(label, () => switchTab(key));
      b.setAttribute('aria-pressed', String(tab === key));
      tabs.append(b);
    }
    body.replaceChildren(
      group(
        tick('Bật bộ lọc nâng cao', a, 'enabled'),
        field('Xếp trước khi cùng điểm', a, 'ranking', {
          choices: [
            ['NET', 'Thực nhận theo giờ cao'],
            ['NEAR', 'Quãng đường ngắn'],
            ['FEE', 'Phí nhận lớp thấp'],
          ],
        })
      )
    );
    panel.replaceChildren();
    if (tab === 'profiles') profiles();
    else if (tab === 'travel') travel();
    else sources();
    drawState();
  }
  const save = button(
    'Lưu bộ lọc nâng cao',
    async () => {
      validate(a);
      if (!confirm('Lưu tất cả hồ sơ, ngưỡng, tuyến đường và nguồn tin?')) return;
      try {
        await api('PUT', 'tutor-bot/config', { version: cfg.version, body: { ...base, advanced: a } });
      } catch (e) {
        if (e.status === 400)
          throw Error('Kiểm tra các tên, ngưỡng, tuyến đường và nguồn bị trùng hoặc vượt giới hạn.');
        if ([409, 412].includes(e.status))
          throw Error('Cấu hình đã đổi. Tải lại trước khi chỉnh sửa để tránh ghi đè.');
        throw e;
      }
      await render();
      notice('Đã lưu bộ lọc nâng cao.');
    },
    true
  );
  const apply = (next, question) => {
    if (!confirm(question)) return;
    a = clone(next);
    tab = 'profiles';
    index = 0;
    edit();
    draw();
  };
  tools.append(
    action('Dùng mẫu 2 hồ sơ', () =>
      apply(exampleSettings(), 'Thay toàn bộ cấu hình nâng cao đang chỉnh bằng ví dụ? Chỉ lưu mẫu trong Demo.')
    ),
    action('Hoàn tác chỉnh sửa', () => apply(original, 'Bỏ các chỉnh sửa chưa lưu?'))
  );
  bar.append(badge, state, save);
  card.append(
    bar,
    message(
      'Khi bật, các hồ sơ bên dưới thay phần môn, khối, hình thức, khu vực và ngưỡng trong bộ lọc cơ bản. Đối tượng gia sư, giới tính, kinh nghiệm, nhóm và người gửi vẫn dùng chung.'
    ),
    body,
    tools,
    tabs,
    panel
  );
  draw();
  return [card];
}
