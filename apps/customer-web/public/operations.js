const events = {
  START: 'Dịch vụ bắt đầu',
  STOP: 'Đã đóng dịch vụ',
  WATCHING: 'Bắt đầu theo dõi',
  WORKER_DOWN: 'Worker gián đoạn',
  API_DOWN: 'API chưa sẵn sàng',
  API_OK: 'API hoạt động lại',
  WORKER_OK: 'Worker hoạt động lại',
  BACKUP_FAILED: 'Sao lưu thất bại',
  BACKUP_OK: 'Đã xác minh bản sao lưu',
  SESSION: 'Kiểm tra phiên Zalo',
  GROUPS: 'Kiểm tra nhóm đã chọn',
  CONNECTION: 'Kết nối bị gián đoạn',
  ROUTE: 'Kiểm tra đường truyền đến iPhone',
  MEMORY: 'Bộ nhớ tăng cao',
  OVERFLOW: 'Hàng đợi đầy',
  PROCESSING: 'Lỗi xử lý tin',
  RESTART: 'Khởi động lại dịch vụ',
  RECOVERED: 'Dịch vụ đã phục hồi',
  HUNG: 'Tiến trình không phản hồi',
  CRASH: 'Tiến trình thoát bất thường',
  LIMIT: 'Đã dừng tự phục hồi',
  WAIT_DOCKER: 'Chờ Docker',
  STALLED: 'Hàng đợi không tiến triển',
  SLOW: 'Bộ hẹn giờ bị trễ',
};
const n = (x) => (x == null ? '—' : x.toLocaleString('vi-VN', { maximumFractionDigits: 1 }));
const ms = (x) => (x == null ? '—' : n(x) + ' ms');
const time = (x) => (x ? new Date(x).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');
const uptime = (s) => Math.floor(s / 3600) + 'h ' + (Math.floor(s / 60) % 60) + 'p ' + (s % 60) + 's';
function chart(rows, key, title, color) {
  const element = (tag, attrs) => {
    const x = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, String(v));
    return x;
  };
  const svg = element('svg', { viewBox: '0 0 400 95', role: 'img', 'aria-label': title });
  const max = Math.max(key === 'cpu' ? 5 : 64, ...rows.map((r) => r[key])) * 1.08;
  for (const y of [6, 32, 58, 84])
    svg.append(element('line', { x1: 0, x2: 400, y1: y, y2: y, stroke: 'currentColor', opacity: 0.14 }));
  if (!rows.length) return svg;
  const xy = rows.map((r, i) => [
    rows.length === 1 ? 397 : 3 + (i * 394) / (rows.length - 1),
    84 - (80 * r[key]) / max,
  ]);
  const points = xy.map((p) => p.join(',')).join(' ');
  svg.append(
    element('polygon', { points: xy[0][0] + ',84 ' + points + ' 397,84', fill: color, opacity: 0.12 }),
    element('polyline', { points, fill: 'none', stroke: color, 'stroke-linejoin': 'round', 'stroke-width': 2 }),
    element('circle', { cx: 397, cy: xy.at(-1)[1], r: 3, fill: color })
  );
  return svg;
}
export async function operations(ctx, active) {
  const { el, block, message, button, metrics, api } = ctx;
  const node = (c, ...nodes) => {
    const x = el('div', undefined, c);
    x.append(...nodes);
    return x;
  };
  const out = node('op-stack'),
    stamp = el('small'),
    warning = el('p', undefined, 'op-warn');
  warning.hidden = true;
  warning.setAttribute('role', 'status');
  let paused = false,
    busy = false;
  const pause = button('Tạm ngừng cập nhật', () => {
    paused = !paused;
    pause.textContent = paused ? 'Tiếp tục cập nhật' : 'Tạm ngừng cập nhật';
    if (!paused) return load();
  });
  function draw(s) {
    const m = s.metrics,
      q = m.load,
      f = m.failures,
      p = m.phone,
      b = m.backup,
      t = m.timings,
      h = m.monitor;
    const line = (k, v) => node('op-line', el('span', k), el('b', v));
    const status = node(
      'op-header',
      el('strong', s.enabled ? 'Worker và Bot đã bật' : 'Đang tạm dừng'),
      el('span', m.managed ? 'Có giám sát tiến trình' : 'Chạy thủ công')
    );
    const tips = [];
    if (f.API || f.WORKER) tips.push('Kiểm tra Docker và trạng thái Worker.');
    if (m.risk) tips.push('Bộ nhớ tăng cao. Kiểm tra thêm các ứng dụng đang chạy trên máy.');
    if (q.dropped || q.ocr.dropped || m.errors)
      tips.push('Có tin hoặc ảnh chưa xử lý. Đối chiếu bài gốc ở những nhóm đã chọn.');
    if (b.failed) tips.push('Bản sao lưu gần đây gặp lỗi. Kiểm tra Docker và dung lượng trống.');
    if (m.journalFailed) tips.push('Không cập nhật được nhật ký vận hành trên đĩa.');
    if (m.phase === 'SESSION_EXPIRED') tips.push('Phiên hết hạn. Mở Kết nối nguồn tin rồi đăng nhập lại.');
    if (h?.route === false) tips.push('Kiểm tra kết nối Tailscale của điện thoại.');
    if (p?.failedStore) tips.push('Không ghi được trạng thái thông báo điện thoại.');
    if (tips.length || !s.enabled) status.dataset.warning = 'yes';
    const state = block(
      'Trạng thái dịch vụ',
      status,
      ...tips.map((messageText) => el('p', messageText, 'op-warn')),
      metrics({
        'Đã chạy': uptime(m.up),
        'Nguồn tin':
          {
            IDLE: 'Chưa kết nối',
            WATCHING: 'Đang theo dõi',
            READY: 'Sẵn sàng',
            PAUSED: 'Đã tạm dừng',
            STARTING: 'Đang mở',
            DISCONNECTED: 'Mất kết nối',
            SESSION_EXPIRED: 'Hết phiên',
            LOADING: 'Đang tải',
            QR: 'Chờ quét QR',
            CONNECTING: 'Đang kết nối',
          }[m.phase] || m.phase,
        'Nhóm đã chọn': m.groups,
        'Chờ và đang xử lý': q.pending + ' / ' + q.limit,
        'Tin đã xử lý': m.received,
        'Lớp phù hợp': m.matched,
      })
    );
    const last = m.samples.at(-1);
    function plot(key, name, unit, color) {
      const vals = m.samples.map((x) => x[key]);
      return node(
        'op-plot',
        el('small', name),
        el('strong', last ? n(last[key]) + unit : 'Đợi mẫu đầu tiên'),
        chart(m.samples, key, name, color),
        node(
          'op-line',
          el(
            'small',
            vals.length < 2
              ? 'Mỗi 5 giây'
              : vals.length < 121
                ? (vals.length - 1) * 5 + ' giây gần nhất'
                : '10 phút gần nhất'
          ),
          el('small', vals.length ? 'Đỉnh ' + n(Math.max(...vals)) + unit : '—')
        )
      );
    }
    state.lastElementChild.classList.add('op-state');
    const resources = block(
      'Tài nguyên tiến trình chính',
      node(
        'op-grid',
        plot('cpu', 'CPU · quy đổi theo một lõi', '%', '#57d5bb'),
        plot('rss', 'RAM · RSS', ' MiB', '#83afff')
      ),
      metrics({
        'Heap JS': last ? n(last.heap) + ' MiB' : '—',
        'Đỉnh RAM từ khi mở': m.peak ? n(m.peak) + ' MiB' : '—',
        'Tăng heap sau 10 phút': m.growth == null ? '—' : n(m.growth) + ' MiB',
        'Độ trễ bộ hẹn giờ': ms(m.lag),
      }),
      message(
        'Mỗi 5 giây lấy một mẫu Node.js. CPU có thể vượt 100% khi dùng nhiều lõi. Docker, trình duyệt và tiến trình con được tính riêng.'
      )
    );
    const row = (...v) => node('op-latency', ...v.map((x) => el('span', x)));
    const latency = block(
      'Thời gian xử lý',
      row('Công đoạn', 'Lượt', 'P50', 'P95'),
      ...[
        ['wait', 'Chờ xử lý'],
        ['parse', 'Phân tích chữ'],
        ['compute', 'Xử lý sau khi lấy tin'],
        ['intake', 'Từ nhận tin đến ghi xong'],
        ['push', 'Đến lần gửi push đầu'],
        ['ocr', 'Đọc ảnh'],
        ['tick', 'Vòng Worker'],
      ].map(([k, title]) => row(title, n(t[k].count), ms(t[k].p50), ms(t[k].p95))),
      message(
        'P50 là trung vị. 95% mẫu có thời gian không vượt quá P95. Mỗi công đoạn dùng tối đa 256 lượt gần nhất. Các khoảng thời gian có thể chồng lên nhau. Push tính đến lúc gọi dịch vụ gửi, chưa xác nhận iPhone đã nhận.'
      )
    );
    const queue = block(
      'Hàng đợi và thông báo',
      line('Tin nhận vào hàng đợi', n(q.admitted)),
      line('Đỉnh số tin cùng lúc', n(q.peak)),
      line('Bộ nhớ ước tính', n(q.bytes / 1024) + ' / ' + n(q.capacity / 1024) + ' KiB'),
      line('Tin bị bỏ do đầy', n(q.dropped)),
      line('Bỏ khi đổi phiên hoặc dừng', n(q.discarded)),
      line('Lỗi xử lý', n(m.errors)),
      line('Ảnh chờ duyệt / bỏ qua', q.ocr.pending + ' / ' + q.ocr.dropped),
      ...(p
        ? [
            line('Push đang chờ / gửi lại', p.pending + ' / ' + p.retries),
            line('Dịch vụ nhận / thất bại', p.accepted + ' / ' + p.failed),
          ]
        : [message('Thông báo điện thoại chưa bật trong lần chạy này.')])
    );
    const recovery = block(
      'Tự phục hồi và sao lưu',
      line('Lần khởi động lại trong phiên', n(m.attempt)),
      line('Nhịp Worker gần nhất', time(s.heartbeat)),
      line('Chu kỳ kiểm tra', ms(m.delay)),
      line('Tự theo dõi', h?.automatic ? 'Đang bật' : h?.armed ? 'Đã cấp quyền' : 'Đang tắt'),
      line('Số lần thử nối lại', n(h?.tries)),
      line('Thử tiếp', time(h?.retryAt)),
      line(
        'Sao lưu',
        b.running ? 'Đang chạy' : b.failed ? 'Cần kiểm tra' : b.lastAt ? 'Đã xác minh' : 'Chưa có'
      ),
      line('Bản gần nhất', time(b.lastAt)),
      line('Lần tự động kế tiếp', time(b.next)),
      message(
        m.managed
          ? 'Tối đa 3 lần tự khởi động lại trong 15 phút. Quyền theo dõi và trạng thái Worker được kiểm tra lại mỗi lần.'
          : 'Để giám sát cả khi tiến trình thoát, dùng trình chạy nền G15.12 trong PERSONAL.'
      )
    );
    const log = block(
      'Nhật ký vận hành',
      ...m.history.map((r) => line(events[r.kind] || 'Kiểm tra dịch vụ', time(r.at))),
      message('Hiện tối đa 30 sự kiện gần nhất theo giờ Việt Nam. Chỉ lưu thời điểm và loại sự kiện.')
    );
    out.replaceChildren(state, resources, latency, node('op-grid', queue, recovery), log);
  }
  async function load() {
    if (busy || !active()) return;
    busy = true;
    try {
      const s = await api('GET', 'tutor-worker/operations');
      if (active()) {
        draw(s);
        warning.hidden = true;
        stamp.textContent = 'Cập nhật lúc ' + time(Date.now());
      }
    } catch (e) {
      if (!out.childNodes.length) throw e;
      warning.hidden = false;
      warning.textContent = 'Mất kết nối. Số liệu dưới đây là lần cập nhật trước. Đang thử lại.';
    } finally {
      busy = false;
    }
  }
  await load();
  async function refresh() {
    if (!out.isConnected || !active()) return;
    if (!document.hidden && !paused) await load();
    if (out.isConnected && active()) setTimeout(refresh, 5000);
  }
  setTimeout(refresh, 5000);
  return [node('op-top', stamp, button('Cập nhật ngay', load, true), pause), warning, out];
}
