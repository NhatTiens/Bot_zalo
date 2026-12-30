const HOME = '@home',
  name = (s) => (s === HOME ? 'Điểm xuất phát' : s);
const R = Math.PI / 180;
function project(lat, lon, z) {
  const scale = 256 * 2 ** z;
  return {
    x: (scale * (lon + 180)) / 360,
    y: (scale * (1 - Math.asinh(Math.tan(Math.max(-85, Math.min(85, lat)) * R)) / Math.PI)) / 2,
  };
}
function inverse(x, y, z) {
  const scale = 256 * 2 ** z;
  return {
    lon: Math.max(-180, Math.min(180, (x / scale) * 360 - 180)),
    lat: Math.max(-85, Math.min(85, Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / scale))) / R)),
  };
}
export function atlas(state, ctx) {
  const {
    el,
    button,
    make,
    grid,
    line,
    tag,
    field,
    label,
    select,
    section,
    message,
    block,
    save,
    post,
    notice,
  } = ctx;
  const pins = state.points;
  const initial = pins.find((p) => p.name === HOME) || pins[0] || { lat: 10.772, lon: 106.698 };
  let z = 12,
    center = initial,
    tiles = false,
    sequence = 0,
    shape = [],
    highlight = null;
  const canvas = el('canvas', undefined, 'p20-map');
  canvas.width = 960;
  canvas.height = 428;
  canvas.setAttribute('aria-label', 'Bản đồ khu vực. Bấm để chọn tọa độ hoặc nhập bên dưới.');
  const g = canvas.getContext('2d');
  function fit(points) {
    if (points.length < 2) return;
    const ys = points.map((c) => c[1]),
      xs = points.map((c) => c[0]);
    center = { lat: (Math.max(...ys) + Math.min(...ys)) / 2, lon: (Math.max(...xs) + Math.min(...xs)) / 2 };
    z = 17;
    while (z > 4) {
      const tl = project(Math.max(...ys), Math.min(...xs), z),
        br = project(Math.min(...ys), Math.max(...xs), z);
      if (br.x - tl.x < 690 && br.y - tl.y < 300) break;
      z--;
    }
  }
  fit(pins.map((p) => [p.lon, p.lat]));
  const info = message(''),
    coords = el('strong');
  const anchor = field(HOME);
  const lat = field(initial.lat, 'number', '0.001'),
    lon = field(initial.lon, 'number', '0.001');
  const kind = select(
    [
      ['home', 'Điểm xuất phát'],
      ['place', 'Khu vực dạy'],
    ],
    pins.some((x) => x.name === HOME) ? 'place' : 'home'
  );
  anchor.value = '';
  anchor.placeholder = 'Ví dụ Quận 1';
  anchor.maxLength = 48;
  const named = label('Tên khu vực', anchor);
  named.hidden = kind.value === 'home';
  kind.onchange = () => {
    named.hidden = kind.value === 'home';
  };
  const link = (t, h) => {
    const a = el('a', t);
    a.href = h;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };
  const credits = line(
    link('© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'),
    link('Sửa bản đồ', 'https://www.openstreetmap.org/fixthemap'),
    link('OSRM · FOSSGIS', 'https://routing.openstreetmap.de/about.html')
  );
  let occupied = [];
  function marker(p, label, color) {
    const c = project(center.lat, center.lon, z),
      pt = project(p.lat, p.lon, z);
    const x = pt.x - c.x + 480,
      y = pt.y - c.y + 214;
    if (x < -9 || x > 969 || y < -9 || y > 437) return;
    if (label.length > 24) label = label.slice(0, 22) + '…';
    g.beginPath();
    g.arc(x, y, 9, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.stroke();
    g.font = 'bold 17px system-ui';
    const w = g.measureText(label).width;
    for (const dy of [0, -34, 34, -68, 68]) {
      for (const left of [x + 16, x - w - 22]) {
        const y1 = y + dy;
        if (
          left < 6 ||
          left + w > 951 ||
          y1 < 16 ||
          y1 > 412 ||
          occupied.some((r) => left < r.right + 8 && left + w > r.left - 8 && Math.abs(y1 - r.y) < 32)
        )
          continue;
        if (dy) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(left > x ? left : left + w, y1);
          g.strokeStyle = color;
          g.lineWidth = 2;
          g.stroke();
        }
        occupied.push({ left, right: left + w, y: y1 });
        g.fillStyle = '#102638';
        g.fillRect(left - 5, y1 - 15, w + 12, 29);
        g.fillStyle = '#fff';
        g.fillText(label, left, y1 + 6);
        return;
      }
    }
  }
  function paint() {
    const stamp = ++sequence,
      c = project(center.lat, center.lon, z);
    const ox = c.x - 480,
      oy = c.y - 214;
    const base = document.createElement('canvas');
    base.width = 960;
    base.height = 428;
    const bg = base.getContext('2d');
    bg.fillStyle = '#162839';
    bg.fillRect(0, 0, 960, 428);
    bg.strokeStyle = '#294458';
    bg.lineWidth = 1;
    for (let i = 0; i <= 960; i += 48) {
      bg.beginPath();
      bg.moveTo(i, 0);
      bg.lineTo(i, 428);
      bg.stroke();
      bg.beginPath();
      bg.moveTo(0, i);
      bg.lineTo(960, i);
      bg.stroke();
    }
    const overlay = () => {
      if (stamp !== sequence) return;
      g.drawImage(base, 0, 0);
      occupied = [];
      if (!shape.length) {
        const index = new Map(pins.map((p) => [p.name, project(p.lat, p.lon, z)]));
        const known = new Set();
        for (const l of state.legs) {
          const a = index.get(l.from),
            b = index.get(l.to),
            id = JSON.stringify([l.from, l.to].sort());
          if (!a || !b || known.has(id)) continue;
          known.add(id);
          g.save();
          g.beginPath();
          g.moveTo(a.x - ox, a.y - oy);
          g.lineTo(b.x - ox, b.y - oy);
          g.strokeStyle = tiles ? '#334c71' : '#61c5c1';
          g.lineWidth = 3;
          g.setLineDash([8, 8]);
          g.stroke();
          g.restore();
        }
      }
      if (shape.length) {
        g.beginPath();
        for (const [i, [lon, lat]] of shape.entries()) {
          const p = project(lat, lon, z);
          if (i) g.lineTo(p.x - ox, p.y - oy);
          else g.moveTo(p.x - ox, p.y - oy);
        }
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.strokeStyle = '#fff';
        g.lineWidth = 9;
        g.stroke();
        g.strokeStyle = '#2855d6';
        g.lineWidth = 5;
        g.stroke();
      }
      for (const p of pins) marker(p, name(p.name), p.name === HOME ? '#e48b29' : '#05a58a');
      if (highlight) marker(highlight, 'Đang chọn', '#db5374');
      const km = (100 * 156.54303392 * Math.cos(center.lat * R)) / 2 ** z;
      g.fillStyle = '#102638';
      g.fillRect(16, 374, 128, 42);
      g.fillStyle = '#fff';
      g.font = '15px system-ui';
      g.fillText(km >= 1 ? km.toFixed(1) + ' km' : Math.round(km * 1000) + ' m', 30, 395);
      g.fillRect(30, 402, 100, 3);
    };
    overlay();
    coords.textContent = center.lat.toFixed(3) + ', ' + center.lon.toFixed(3) + ' · z' + z;
    info.textContent = tiles
      ? 'Nền đường đang bật cho trang này.'
      : 'Sơ đồ tọa độ cục bộ. Chưa tải nền đường.';
    if (!tiles) return;
    for (let x = Math.floor(ox / 256); x <= Math.floor((ox + 959) / 256); x++)
      for (let y = Math.floor(oy / 256); y <= Math.floor((oy + 427) / 256); y++) {
        if (x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) continue;
        const im = new Image();
        im.referrerPolicy = 'origin';
        im.crossOrigin = 'anonymous';
        im.onload = () => {
          if (stamp === sequence) {
            bg.drawImage(im, Math.round(x * 256 - ox), Math.round(y * 256 - oy));
            overlay();
          }
        };
        im.onerror = () => {
          if (stamp === sequence)
            info.textContent = 'Không tải đủ nền đường. Các ghim và số liệu đã lưu vẫn dùng được.';
        };
        im.src = 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
      }
  }
  canvas.addEventListener('click', (e) => {
    const box = canvas.getBoundingClientRect(),
      c = project(center.lat, center.lon, z);
    const p = inverse(
      c.x + ((e.clientX - box.left) / box.width) * 960 - 480,
      c.y + ((e.clientY - box.top) / box.height) * 428 - 214,
      z
    );
    lat.value = p.lat.toFixed(3);
    lon.value = p.lon.toFixed(3);
    highlight = p;
    paint();
  });
  function move(dx, dy) {
    const c = project(center.lat, center.lon, z);
    center = inverse(c.x + dx, c.y + dy, z);
    paint();
  }
  const toggle = button('Bật nền đường', () => {
    if (
      !tiles &&
      !confirm(
        'Tải các ô bản đồ đang xem từ OpenStreetMap? Nhà cung cấp có thể thấy địa chỉ IP, nguồn trang và khu vực đang xem.'
      )
    )
      return;
    tiles = !tiles;
    toggle.textContent = tiles ? 'Tắt nền đường' : 'Bật nền đường';
    paint();
  });
  const map = block(
    'Khu vực dạy',
    line(
      toggle,
      button('−', () => {
        z = Math.max(4, z - 1);
        paint();
      }),
      button('+', () => {
        z = Math.min(18, z + 1);
        paint();
      }),
      button('←', () => move(-310, 0)),
      button('↑', () => move(0, -160)),
      button('↓', () => move(0, 160)),
      button('→', () => move(310, 0)),
      coords
    ),
    canvas,
    credits,
    info,
    message('Nét đứt nối hai ghim đã có chặng. Nét xanh liền hiển thị đường vừa tra, chỉ giữ khi đang xem.')
  );
  paint();
  const inputPoint = () => {
    if (!lat.value || !lon.value || Math.abs(+lat.value) > 85 || Math.abs(+lon.value) > 180)
      throw Error('Kiểm tra lại vĩ độ và kinh độ.');
    return { name: kind.value === 'home' ? HOME : anchor.value.trim(), lat: +lat.value, lon: +lon.value };
  };
  const add = block(
    'Ghim vị trí gần đúng',
    message(
      'Chọn một mốc công cộng gần nơi dạy. Dùng đúng tên khu vực của lớp. Tọa độ được làm tròn 3 số lẻ. Không ghi địa chỉ nhà hay tên học sinh.'
    ),
    grid(label('Loại điểm', kind), named, label('Vĩ độ', lat), label('Kinh độ', lon)),
    line(
      button('Đến tọa độ', () => {
        center = highlight = inputPoint();
        paint();
      }),
      button(
        'Lưu điểm',
        async () => {
          const point = inputPoint();
          if (!point.name) throw Error('Nhập tên khu vực.');
          if (!confirm('Lưu ' + name(point.name) + '? Đổi tọa độ sẽ xóa các chặng cũ liên quan.')) return;
          await save({ action: 'point', point, confirm: true }, 'Đã lưu ghim trên máy.');
        },
        true
      )
    )
  );
  for (const p of pins)
    add.append(
      section(
        line(
          el('strong', name(p.name)),
          message(p.lat + ', ' + p.lon),
          button('Xem điểm', () => {
            highlight = null;
            center = p;
            lat.value = p.lat;
            lon.value = p.lon;
            kind.value = p.name === HOME ? 'home' : 'place';
            anchor.value = p.name === HOME ? '' : p.name;
            kind.onchange();
            paint();
            canvas.scrollIntoView({ block: 'center' });
          }),
          button('Xóa điểm', async () => {
            if (confirm('Xóa điểm và các chặng liên quan?'))
              await save({ action: 'unpin', name: p.name, confirm: true }, 'Đã xóa ghim.');
          })
        )
      )
    );
  const names = [
    ...new Set([
      HOME,
      ...pins.map((p) => p.name),
      ...state.zones,
      ...state.available.filter((x) => x.mode === 'OFFLINE' && x.area).map((x) => x.area),
      ...state.legs.flatMap((x) => [x.from, x.to]),
    ]),
  ];
  const choices = names.map((s) => [s, name(s)]),
    from = select(choices, HOME),
    to = select(choices, names[1] ?? HOME);
  const km = field('', 'number', '0.1'),
    minutes = field('', 'number'),
    peak = field(0, 'number'),
    both = field('', 'checkbox');
  const reset = () => {
    km.value = minutes.value = '';
    both.checked = false;
    shape = [];
    paint();
  };
  from.onchange = to.onchange = reset;
  const load = button('Tra đường ô tô', async () => {
    const a = pins.find((p) => p.name === from.value),
      b = pins.find((p) => p.name === to.value);
    if (!a || !b || a === b) throw Error('Lưu hai ghim khác nhau trước khi tra đường.');
    if (
      !confirm(
        'Gửi hai tọa độ gần đúng đến routing.openstreetmap.de để tra đường ô tô? Máy chủ có lưu nhật ký yêu cầu. Không gửi nội dung Zalo, tên hoặc hồ sơ lớp.'
      )
    )
      return;
    reset();
    let r;
    try {
      r = await post({ action: 'route', from: a.name, to: b.name, consent: true });
    } catch (e) {
      if (e.status === 503) throw Error('Chưa tra được tuyến. Thử lại hoặc nhập số liệu bạn đã đo.');
      throw e;
    }
    km.value = r.km;
    minutes.value = r.minutes;
    fit(r.line);
    highlight = null;
    shape = r.line;
    paint();
    canvas.scrollIntoView({ block: 'center' });
    notice('Ước tính ' + r.km + ' km · ' + r.minutes + ' phút. Kiểm tra rồi lưu chặng.');
  });
  const form = block(
    'Thời gian từng chiều',
    message(
      'Nhập số liệu đã đo hoặc tra một chặng ô tô từ hai ghim. OSRM không cung cấp tình trạng kẹt xe trực tiếp. Với xe máy, hãy dùng thời gian bạn đo.'
    ),
    grid(label('Đi từ', from), label('Đi đến', to)),
    line(
      load,
      button('Đảo chiều', () => {
        const a = from.value;
        from.value = to.value;
        to.value = a;
        reset();
      })
    ),
    grid(label('Quãng đường (km)', km), label('Thời gian (phút)', minutes), label('Dự phòng (phút)', peak)),
    line(
      make('label', 'p20-check', both, ' Dùng cho cả hai chiều'),
      button(
        'Lưu chặng',
        async () => {
          if (!km.value || !minutes.value || from.value === to.value)
            throw Error('Chọn hai nơi khác nhau rồi nhập quãng đường và số phút.');
          if (!confirm('Lưu chặng đã xác nhận? Việc ghi đè sẽ xóa các lần đo cũ của chặng này.')) return;
          await save(
            {
              action: 'leg',
              from: from.value,
              to: to.value,
              minutes: +minutes.value,
              km: +km.value,
              peak: +peak.value,
              both: both.checked,
            },
            'Đã lưu thời gian di chuyển.'
          );
        },
        true
      )
    )
  );
  const legs = block(
    'Các chặng đã lưu',
    message(
      'Ưu tiên trung vị của 7 lần đo mới nhất, cộng phút dự phòng. Nếu số lần đo chẵn, dùng giá trị ở giữa lớn hơn. Thiếu chặng sẽ dùng hồ sơ nâng cao nếu có. Lớp trực tiếp cần đủ hai chiều để tối ưu.'
    )
  );
  if (!state.legs.length)
    legs.append(
      message(
        'Chưa có chặng. Hãy ghim điểm xuất phát và một khu vực hoặc dùng các vùng đã khai báo trong Hồ sơ nâng cao.'
      )
    );
  for (const l of state.legs) {
    const obs = field('', 'number');
    obs.placeholder = 'Phút thực tế';
    legs.append(
      section(
        line(el('strong', name(l.from) + ' → ' + name(l.to)), tag(l.km + ' km · ' + l.actual + ' phút')),
        message(
          'Ban đầu ' +
            l.minutes +
            ' phút · dự phòng ' +
            l.peak +
            ' phút · ' +
            (l.observed.length ? 'đã đo ' + l.observed.join(', ') + ' phút' : 'chưa ghi lần đi nào')
        ),
        line(
          label('Thời gian đã đi (phút)', obs),
          button('Ghi lần đi', () =>
            save(
              { action: 'measure', from: l.from, to: l.to, minutes: +obs.value },
              'Đã tính lại thời gian của chặng.'
            )
          ),
          button('Xóa chặng', async () => {
            if (confirm('Xóa chặng và các lần đo?'))
              await save({ action: 'remove', from: l.from, to: l.to }, 'Đã xóa chặng.');
          })
        )
      )
    );
  }
  const sync = block(
    'Dùng trong bộ lọc lớp mới',
    message(
      'Hai chiều được quy về số phút và số km lớn hơn để so với giới hạn của hồ sơ nâng cao. Việc lưu hoặc đo chặng không tự đổi bộ lọc.'
    )
  );
  if (!state.advanced)
    sync.append(
      message(
        'Lưu Hồ sơ nâng cao trước khi đồng bộ. Cần bật hồ sơ hỗ trợ dạy trực tiếp để xét lớp theo khu vực.'
      )
    );
  else {
    let found = false;
    for (const out of state.legs.filter((l) => l.from === HOME)) {
      const back = state.legs.find((l) => l.from === out.to && l.to === HOME);
      if (!back) continue;
      found = true;
      const minutes = Math.max(out.actual, back.actual),
        km = Math.max(out.km, back.km);
      const row = line(el('strong', out.to), tag(km + ' km · ' + minutes + ' phút'));
      if (minutes > 180) row.append(message('Vượt giới hạn 180 phút của bộ lọc.'));
      else
        row.append(
          button('Đồng bộ khu vực', async () => {
            if (
              !confirm(
                'Cập nhật vùng ' +
                  out.to +
                  ' của hồ sơ nâng cao? Lớp đã phân tích theo bộ lọc cũ có thể cần kiểm tra lại.'
              )
            )
              return;
            await save(
              { action: 'sync', name: out.to, configVersion: state.configVersion, confirm: true },
              'Đã cập nhật khu vực. Kiểm tra danh sách vùng được phép trong Hồ sơ nâng cao.'
            );
          })
        );
      sync.append(row);
    }
    if (!found) sync.append(message('Lưu đủ hai chiều đi và về với cùng tên khu vực để đồng bộ.'));
  }
  return [map, add, form, legs, sync];
}
