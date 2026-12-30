import { dashboard } from './dashboard.js';
const $ = (id) => document.getElementById(id),
  view = $('view'),
  status = $('notice');
const node = (tag, text, cls) => {
  const t = document.createElement(tag);
  if (text != null) t.textContent = text;
  if (cls) t.className = cls;
  return t;
};
const group = (tag, ...children) => {
  const t = node(tag);
  t.append(...children);
  return t;
};
const money = (n) => (n == null ? 'Chưa rõ' : n.toLocaleString('vi-VN') + ' đ');
const clock = (t) => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
const when = (ms) =>
  new Date(ms).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
const title = (o) =>
  o.health
    ? 'Kiểm tra máy tính'
    : o.test
      ? 'Thông báo thử'
      : o.subject + (o.grade ? ' ' + o.grade : '') + (o.code ? ' · ' + o.code : '');
const schedule = (o) =>
  o.schedule
    ?.map((t) => (t.weekday === 7 ? 'CN' : 'T' + (t.weekday + 1)) + ' ' + clock(t.start) + '–' + clock(t.end))
    .join(', ') || 'Kiểm tra trên máy tính';
const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let pending = false,
  reg,
  token,
  info,
  generation = 0;
function message(s, bad = false) {
  status.textContent = s;
  status.className = bad ? 'bad' : '';
}
// IndexedDB stays scoped to this HTTPS origin and port. This is a revocable
// scoped device credential, never a Zalo session or Dashboard access token.
async function credential(value) {
  const db = await new Promise((ok, no) => {
    const r = indexedDB.open('lop-moi-1511', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('device');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(Error('storage'));
  });
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction('device', value === undefined ? 'readonly' : 'readwrite');
      const s = t.objectStore('device'),
        r =
          value === undefined
            ? s.get('access')
            : value === null
              ? s.delete('access')
              : s.put(value, 'access');
      t.oncomplete = () => ok(r.result);
      t.onabort = () => no(Error('storage'));
    });
  } finally {
    db.close();
  }
}
async function api(path, body) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch('/m/' + path, {
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    headers,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Object.assign(Error('api'), { status: response.status });
  return response.json();
}
function fail(e) {
  const errors = {
    400: 'Thiết bị chưa hỗ trợ cấu hình push này. Hãy dùng Safari trên iPhone hoặc Chrome trên Android.',
    403: 'Mã không đúng hoặc đã hết hạn. Hãy tạo mã mới trên Dashboard.',
    409: 'Đã đủ 5 thiết bị. Thu hồi thiết bị cũ trước khi ghép.',
    503: 'Máy tính chưa sẵn sàng. Kiểm tra AutoTutor trên máy tính.',
  };
  message(
    errors[e.status] ??
      (e.name === 'NotAllowedError'
        ? 'Hãy cho phép thông báo trong cài đặt điện thoại rồi thử lại.'
        : e.message === 'storage'
          ? 'Không lưu được quyền ghép. Kiểm tra dung lượng và chế độ riêng tư.'
          : 'Chưa kết nối được. Kiểm tra Tailscale, Internet và PowerShell trên máy tính rồi tải lại.'),
    true
  );
}
const bytes = (s) =>
  Uint8Array.from(
    atob(
      s
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(s.length / 4) * 4, '=')
    ),
    (x) => x.charCodeAt(0)
  );
function sameKey(sub, key) {
  const prev = sub?.options?.applicationServerKey;
  if (!prev) return true;
  const a = new Uint8Array(prev);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}
async function pair(input, button) {
  if (pending || !input.reportValidity()) return;
  pending = true;
  button.disabled = true;
  try {
    // Request permission directly inside the user's click, before any network await.
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      message('Chưa có quyền thông báo. Vào Cài đặt để cho phép Lớp mới.', true);
      return;
    }
    const key = bytes(info.publicKey);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub, key)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const { endpoint, keys } = sub.toJSON();
    const result = await api('pair', {
      code: input.value,
      platform: ios ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Web',
      subscription: { endpoint, keys },
    });
    input.value = '';
    try {
      await credential(result.token);
    } catch (e) {
      token = result.token;
      await api('unlink', {}).catch(() => {});
      token = null;
      throw e;
    }
    token = result.token;
    location.hash = '';
    await refresh(true);
  } catch (e) {
    fail(e);
  } finally {
    button.disabled = false;
    pending = false;
  }
}
function showPair() {
  const title = node('h1', 'Ghép điện thoại');
  const intro = node('p', 'Trên máy tính, mở Điện thoại và chọn Tạo mã ghép. Mã có hiệu lực 5 phút.');
  const code = node('input');
  code.type = 'text';
  code.inputMode = 'numeric';
  code.autocomplete = 'one-time-code';
  code.required = true;
  code.pattern = '[0-9]{8}';
  code.maxLength = 8;
  code.placeholder = '00000000';
  const lab = group('label', node('span', 'Mã ghép 8 chữ số'), code);
  const btn = node('button', 'Ghép và bật thông báo');
  btn.onclick = () => pair(code, btn);
  view.replaceChildren(
    group(
      'section',
      title,
      intro,
      lab,
      btn,
      node(
        'small',
        'Quyền bổ sung do bạn cấp trên máy tính. Không nhập mật khẩu Zalo. Khi ghép, máy tính có thể gửi thông báo qua dịch vụ push của trình duyệt.'
      )
    )
  );
}
function draw(inbox) {
  const items = inbox.items,
    id = location.hash.match(/^#\/lop\/([a-f0-9-]{36})$/)?.[1];
  view.replaceChildren();
  if (id) {
    const o = items.find((o) => o.id === id),
      b = node('button', '← Tất cả thông báo', 'back');
    b.onclick = () => {
      location.hash = '';
    };
    view.append(b);
    if (!o) {
      view.append(
        group(
          'section',
          node('h2', 'Không còn thông báo này'),
          node('p', 'Hộp thư giữ tối đa 100 mục trong 24 giờ.')
        )
      );
      return;
    }
    const card = group('article', node('small', when(o.at) + ' · Giờ Việt Nam'), node('h1', title(o)));
    if (o.health)
      card.append(
        node(
          'p',
          {
            SESSION: 'Kiểm tra phiên đã lưu và đăng nhập lại nếu cần.',
            WORKER: 'Kiểm tra hoạt động của Worker.',
            MEMORY: 'Bộ nhớ tăng cao. Kiểm tra trang Vận hành trên PC.',
            OVERFLOW: 'Hàng đợi đầy, có thể đã bỏ lỡ tin.',
            PROCESSING: 'Một tin chưa được xử lý. Kiểm tra hệ thống trên PC.',
            RECOVERED: 'Dịch vụ đã chạy lại. Hãy kiểm tra trạng thái theo dõi nhóm.',
            BACKUP_FAILED: 'Sao lưu chưa thành công. Kiểm tra Docker và dung lượng trống.',
            ROUTE: 'Kiểm tra kết nối Tailscale.',
            GROUPS: 'Danh sách nhóm hoặc tài khoản đã thay đổi.',
            CONNECTION: 'Kiểm tra mạng và kết nối nguồn tin.',
          }[o.health]
        )
      );
    else if (o.test)
      card.append(
        node('p', 'Bạn đã mở đúng thông báo thử. Hãy bật theo dõi nhóm trên máy tính để nhận lớp mới.')
      );
    else {
      const dl = node('dl');
      for (const [term, val] of [
        ['Hình thức', { ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp' }[o.mode] ?? 'Chưa rõ'],
        ['Lịch dạy', schedule(o)],
        ['Phí', o.fee === null ? 'Chưa rõ' : o.fee + '%'],
        ['Thực nhận ước tính', o.net === null ? 'Chưa tính' : money(o.net) + '/buổi'],
        ['Điểm', o.score === null ? 'Chưa rõ' : o.score + '/100'],
        ['Mức báo', o.high ? 'Ưu tiên' : 'Thông thường'],
      ]) {
        dl.append(group('div', node('dt', term), node('dd', val)));
      }
      card.append(
        node('b', o.pay == null ? 'Chưa rõ học phí' : money(o.pay) + '/buổi', 'price'),
        dl,
        node('small', 'Xem lại tin trong nhóm trước khi nhận lớp. Ứng dụng không tự phản hồi.')
      );
    }
    view.append(card);
    return;
  }
  view.append(node('h1', 'Thông báo gần đây'));
  if (!items.length)
    view.append(
      group(
        'section',
        node('h2', 'Đã ghép thành công'),
        node('p', 'Nhấn Gửi thử trên máy tính. Các lớp mới đủ điều kiện sẽ xuất hiện tại đây.')
      )
    );
  for (const o of items) {
    const a = node('a');
    a.href = '#/lop/' + o.id;
    const row = group(
      'div',
      node(
        'span',
        o.health ? 'Hệ thống' : o.test ? 'Kiểm thử' : o.high ? 'Ưu tiên' : 'Phù hợp',
        o.high ? 'tag hot' : 'tag'
      ),
      node('small', when(o.at))
    );
    row.className = 'split';
    a.append(row, node('h2', title(o)));
    if (!o.test)
      a.append(node('b', o.pay == null ? 'Xem chi tiết' : money(o.pay) + '/buổi'), node('p', schedule(o)));
    view.append(a);
  }
  view.append(node('small', 'Tối đa 100 mục trong 24 giờ · Giờ Việt Nam'));
}
async function refresh(force = false) {
  if (pending && !force) return;
  const seq = ++generation;
  view.replaceChildren();
  message('Đang cập nhật…');
  try {
    info = await api('info');
    $('mode').textContent = info.mode === 'DEMO' ? 'Mô phỏng' : 'Cá nhân';
    if (ios && !standalone) {
      message('Cài đặt trên iPhone');
      view.append(
        group(
          'section',
          node('h1', 'Thêm vào màn hình chính'),
          node(
            'p',
            'Trong Safari, nhấn Chia sẻ → Thêm vào Màn hình chính → Thêm. Mở biểu tượng Lớp mới để ghép điện thoại. Yêu cầu iOS 16.4 trở lên.'
          )
        )
      );
      return;
    }
    if (!('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) {
      message('Trình duyệt này chưa hỗ trợ Web Push. Mở bằng trình duyệt hệ thống qua HTTPS.', true);
      return;
    }
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(Error('sw')), 15000)),
    ]);
    token = await credential();
    if (seq !== generation) return;
    $('unlink').hidden = !token;
    if (!token) {
      message(
        standalone
          ? 'Kết nối riêng qua Tailscale'
          : 'Trong Chrome, chọn Cài đặt ứng dụng hoặc Thêm vào màn hình chính.'
      );
      showPair();
      return;
    }
    const [inbox, sub] = await Promise.all([api('inbox'), reg.pushManager.getSubscription()]);
    if (seq !== generation || document.hidden) return;
    if (!sub || !sameKey(sub, bytes(info.publicKey)) || Notification.permission !== 'granted') {
      message('Quyền thông báo đã mất. Kiểm tra cài đặt, ngắt ghép và ghép lại.', true);
    } else
      message(
        inbox.device.platform +
          ' · ' +
          inbox.device.id.slice(0, 6) +
          ' · ' +
          (!inbox.enabled ? 'Đang tạm dừng' : inbox.quiet ? 'Giờ yên lặng' : 'Đã ghép')
      );
    await dashboard({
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
      active: () => seq === generation && !document.hidden,
      refresh,
    });
  } catch (e) {
    if (seq !== generation) return;
    if (e.status === 401) {
      view.replaceChildren();
      await credential(null);
      token = null;
      $('unlink').hidden = true;
      message('Quyền xem đã hết hạn hoặc bị thu hồi. Ghép lại nếu cần.', true);
      showPair();
      return;
    }
    fail(e);
  }
}
$('unlink').onclick = async () => {
  if (pending || !confirm('Ngừng nhận thông báo và gỡ quyền xem trên máy này?')) return;
  pending = true;
  try {
    await api('unlink', {});
    await credential(null);
    token = null;
    await reg.pushManager
      .getSubscription()
      .then((s) => s?.unsubscribe())
      .catch(() => {});
    location.hash = '';
    await refresh(true);
  } catch (e) {
    fail(e);
  } finally {
    pending = false;
  }
};
$('reload').onclick = () => refresh();
window.addEventListener('hashchange', () => {
  scrollTo(0, 0);
  refresh();
});
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'new' && token && (!location.hash || location.hash === '#/') && !document.hidden)
    refresh();
  if (e.data?.type === 'open' && /^[a-f0-9-]{36}$/.test(e.data.id)) {
    const h = '#/lop/' + e.data.id;
    if (h === location.hash) refresh();
    else location.hash = h;
  }
});
document.addEventListener('visibilitychange', () => {
  if (pending) return;
  if (document.hidden && token) {
    generation++;
    view.replaceChildren();
    message('Mở ứng dụng để cập nhật.');
  } else if (!document.hidden && token) refresh();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) refresh();
});
refresh();
