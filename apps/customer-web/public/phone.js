const labels = {
  NEW: 'Đã ghép',
  ACCEPTED: 'Dịch vụ push đã nhận',
  RETRY: 'Chờ gửi lại',
  BLOCKED: 'Đã chặn theo trạng thái hệ thống',
  UNKNOWN: 'Chưa xác định kết quả',
  AUTH: 'Lỗi xác thực dịch vụ',
  FAILED: 'Gửi thất bại',
};
const time = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
export async function phoneView({ api, el, message, metrics, button, block, render, notice }) {
  const path = 'phone-admin',
    post = (body) => api('POST', path, { body });
  let s;
  try {
    s = await api('GET', path);
  } catch (e) {
    if (e.status !== 404) throw e;
    return [
      block(
        'Thông báo điện thoại đang tắt',
        message(
          'Khởi động AutoTutor với -PhonePush để dùng trang điện thoại riêng qua Tailscale. Dashboard và theo dõi trên máy vẫn dùng được khi tắt tính năng này.'
        )
      ),
    ];
  }
  const p = s.policy;
  const status = block(
    'Điện thoại · ' + (s.mode === 'DEMO' ? 'Mô phỏng' : 'Cá nhân'),
    metrics({
      'Thông báo': !p.enabled ? 'Tạm dừng' : s.quiet ? 'Giờ yên lặng' : 'Đang bật',
      'Bot và Worker': s.ready ? 'Sẵn sàng' : 'Kiểm tra lại',
      'Nguồn tin': s.watching ? 'Đang theo dõi' : 'Chưa theo dõi',
      'Thiết bị': s.devices.length + '/5',
    }),
    message(
      'Để nhận lớp mới, bật Bot, Worker và theo dõi nhóm tại Kết nối nguồn tin. Giữ PowerShell chạy và máy tính không ngủ.'
    )
  );
  const code = el('div');
  code.setAttribute('aria-live', 'polite');
  const pairing = block(
    'Ghép điện thoại',
    message(
      'Bật Tailscale trên cả hai thiết bị. Mở địa chỉ dưới đây trong Safari hoặc Chrome, thêm vào màn hình chính rồi mở bằng biểu tượng mới.'
    ),
    el('strong', s.origin, 'phone-host'),
    message(
      'Chỉ nhập mã bên dưới trong ứng dụng Lớp mới trên điện thoại của bạn. Mã mới thay mã cũ và hết hạn sau 5 phút.'
    ),
    button(
      'Tạo mã ghép',
      async () => {
        const r = await post({ action: 'code' });
        const digits = el('h2', r.code.slice(0, 4) + ' ' + r.code.slice(4));
        code.replaceChildren(
          digits,
          message('Hết hạn lúc ' + time(r.until) + ' · Một lần duy nhất'),
          button('Hủy mã', async () => {
            await post({ action: 'cancel' });
            code.replaceChildren();
          })
        );
        setTimeout(() => {
          if (code.contains(digits)) code.replaceChildren(message('Mã đã hết hạn.'));
        }, 300000);
      },
      true
    ),
    code
  );
  const grid = el('div', undefined, 'grid phone-grid'),
    inputs = {};
  function field(key, title, type, min, max) {
    const lab = el('label', title),
      input = el('input');
    input.type = type;
    input.name = key;
    if (type === 'checkbox') input.checked = p[key];
    else {
      input.value = String(p[key]);
      input.required = true;
    }
    if (type === 'number') {
      input.min = min;
      input.max = max;
      input.step = '1';
    }
    lab.append(input);
    grid.append(lab);
    inputs[key] = input;
  }
  field('enabled', 'Bật thông báo', 'checkbox');
  field('quiet', 'Dùng giờ yên lặng', 'checkbox');
  field('from', 'Bắt đầu im lặng', 'time');
  field('until', 'Nhận lại từ', 'time');
  field('minScore', 'Điểm tối thiểu (0–100)', 'number', 0, 100);
  field('priorityPay', 'Ưu tiên từ (đ/buổi)', 'number', 1, 100000000);
  field('priorityOnly', 'Chỉ báo lớp ưu tiên', 'checkbox');
  const filters = block(
    'Điều kiện nhận tin',
    grid,
    message(
      'Giờ Việt Nam. Không gửi bù lớp trong giờ yên lặng. Lớp ưu tiên có nguồn ưu tiên theo G15.10 hoặc học phí mỗi buổi đạt ngưỡng. Điểm tối thiểu áp dụng cho cả hai.'
    ),
    button(
      'Lưu điều kiện',
      async () => {
        const policy = {};
        for (const [k, i] of Object.entries(inputs)) {
          if (!i.reportValidity()) return;
          policy[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? i.valueAsNumber : i.value;
        }
        if (policy.from === policy.until) throw Error('Hai mốc giờ cần khác nhau.');
        await post({ action: 'policy', policy });
        await render();
        notice('Đã lưu. Các lượt chờ theo điều kiện cũ đã dừng.');
      },
      true
    )
  );
  const list = block(
    'Thiết bị của tôi',
    message(
      'Sau khi ghép hãy nhấn Tải lại. Gửi thử cần Bot và Worker hoạt động, thông báo bật và ngoài giờ yên lặng. Mỗi lần thử cách nhau ít nhất 10 giây.'
    )
  );
  if (!s.devices.length) list.append(message('Chưa có điện thoại được ghép.'));
  for (const d of s.devices) {
    const row = el('div', undefined, 'item');
    const name = d.platform + ' · ' + d.id.slice(0, 6);
    row.append(
      el('strong', name),
      message('Ghép lúc ' + time(d.at) + ' · ' + labels[d.status] + (d.last ? ' · ' + time(d.last) : '')),
      button(
        'Gửi thử',
        async () => {
          if (!s.ready || s.quiet || !p.enabled)
            throw Error('Kiểm tra Bot, Worker và giờ yên lặng trước khi thử.');
          try {
            await post({ action: 'test', id: d.id });
          } catch (e) {
            if (e.status === 429) throw Error('Chờ 10 giây trước khi thử lại.');
            throw e;
          }
          await render();
          notice('Đã xếp hàng gửi thử. Hãy khóa màn hình điện thoại và kiểm tra, sau đó nhấn Tải lại.');
        },
        true
      ),
      button('Thu hồi', async () => {
        if (confirm('Ngừng gửi và thu hồi quyền xem lớp của ' + name + '?')) {
          await post({ action: 'revoke', id: d.id });
          await render();
        }
      })
    );
    const grid = el('div', undefined, 'grid phone-grid'),
      choices = {};
    for (const [k, label] of Object.entries({
      history: 'Xem lịch sử và lý do lọc',
      feedback: 'Đánh giá lớp cho AI',
      quick: 'Đăng ký nhanh và giữ lịch',
      planning: 'Xem lịch dạy và giờ bận',
      finance: 'Xem tổng thu nhập',
      profiles: 'Xem hồ sơ lọc',
      edit: 'Sửa hồ sơ lọc',
      pause: 'Dừng Worker từ xa',
      health: 'Nhận cảnh báo vận hành',
    })) {
      const l = el('label', label),
        i = el('input');
      i.type = 'checkbox';
      i.checked = d.grants?.includes(k) ?? false;
      choices[k] = i;
      l.append(i);
      grid.append(l);
    }
    choices.feedback.onchange = () => {
      if (choices.feedback.checked) choices.history.checked = true;
    };
    choices.quick.onchange = () => {
      if (choices.quick.checked) choices.history.checked = true;
    };
    choices.history.onchange = () => {
      if (!choices.history.checked) choices.quick.checked = false;
      if (!choices.history.checked) choices.feedback.checked = false;
    };
    choices.edit.onchange = () => {
      if (choices.edit.checked) choices.profiles.checked = true;
    };
    choices.profiles.onchange = () => {
      if (!choices.profiles.checked) choices.edit.checked = false;
    };
    const access = el('details');
    access.append(
      el('summary', 'Quyền điện thoại · ' + (d.grants?.length ?? 0) + '/8'),
      grid,
      message(
        'Chỉ cấp cho thiết bị của bạn. Quyền sửa áp dụng ngay cho bộ lọc chung. Bỏ quyền lịch sử sẽ gỡ các mục lưu riêng từ lịch sử.'
      ),
      button(
        'Lưu quyền',
        async () => {
          const grants = Object.keys(choices).filter((k) => choices[k].checked);
          if (!confirm('Áp dụng ' + grants.length + ' quyền cho ' + name + '?')) return;
          await post({ action: 'access', id: d.id, grants });
          await render();
          notice('Đã cập nhật quyền của ' + name + '. Tải lại trên điện thoại.');
        },
        true
      )
    );
    row.append(access);
    list.append(row);
  }
  const t = s.totals;
  const stats = block(
    'Kết quả từ lúc khởi động',
    metrics({
      'Đã tiếp nhận': t.accepted,
      'Đang chờ': s.pending,
      'Lần thử lại': t.retries,
      'Bỏ qua': t.skipped,
      'Thất bại hoặc chưa rõ': t.failed,
      'Thiết bị hết hạn': t.expired,
    }),
    message(
      'Đã tiếp nhận chỉ cho biết dịch vụ push chấp nhận yêu cầu. Hãy kiểm tra trực tiếp trên màn hình khóa.'
    )
  );
  const m = s.monitor;
  if (!m) return [status, pairing, list, filters, stats];
  const auto = block(
    'Khởi động cùng Windows',
    metrics({
      'Chế độ chạy': m.managed ? 'Tự động' : 'Thủ công',
      'Tự theo dõi': m.armed ? 'Đã cho phép' : 'Tắt',
      'Nhóm đang chọn': m.selected,
      'Kết nối': m.phase,
      'Tailscale 9443': m.route === null ? 'Tự quản lý' : m.route ? 'Sẵn sàng' : 'Đang kiểm tra',
    }),
    message(
      'Để cho phép, bật Bot và Worker rồi theo dõi đúng nhóm với phiên được lưu. Lần chạy bằng trình khởi động sẽ kiểm tra lại tài khoản và nhóm. Đăng nhập Windows tự chạy cần cài riêng bằng g1512.ps1.'
    ),
    message(
      'Dừng theo dõi, đổi nhóm, quên phiên hoặc dừng Worker sẽ hủy quyền. Tắt tự theo dõi vẫn giữ phiên đang hoạt động.'
    ),
    button(
      m.armed ? 'Tắt tự theo dõi' : 'Cho phép tự theo dõi',
      async () => {
        if (!m.armed && !m.canArm) throw Error('Cần theo dõi nhóm hợp lệ và lưu phiên trước.');
        if (
          !confirm(
            m.armed
              ? 'Hủy quyền tự kết nối lại?'
              : 'Cho phép tự kết nối lại với đúng tài khoản và ' +
                  m.selected +
                  ' nhóm đã chọn? Chỉ tiếp tục nếu bạn có quyền xử lý tin.'
          )
        )
          return;
        await post(m.armed ? { action: 'disarm' } : { action: 'arm', confirm: true });
        await render();
      },
      true
    )
  );
  if (m.notice) auto.append(message('Cần kiểm tra trên máy tính · ' + m.notice));
  return [status, pairing, list, auto, filters, stats];
}
