// Optional offline browser test. Only local HTTP, synthetic credentials and a mock subscription.
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { randomUUID, createECDH, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { createHub } from '../apps/phone-pwa/hub.mjs';
import { phoneServer } from '../apps/phone-pwa/server.mjs';
import { createWeb } from '../apps/customer-web/server.mjs';
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright'
);
const start = (s, p = 0) =>
  new Promise((resolve, reject) => {
    s.once('error', reject);
    s.listen(p, '127.0.0.1', () => resolve(s.address().port));
  });
const stop = (s) =>
  new Promise((r) => {
    s.closeAllConnections();
    s.close(r);
  });
const loop = (port) => 'http://127.0.0.1:' + port;
const tmp = createServer(),
  port = await start(tmp);
await stop(tmp);
const origin = loop(port),
  sent = [];
const publicKey = () => createECDH('prime256v1').generateKeys().toString('base64url');
const mobileSession = { worker: true, notice: null },
  sampleId = randomUUID();
let savedProfile;
const localDecision = randomUUID();
let label = null,
  labelVersion = 1;
const hub = createHub({
  async features(b, guard) {
    guard();
    if (b.action === 'quick') {
      const q = b.request;
      assert.equal(q.id, localDecision);
      if (q.action === 'preview')
        return {
          stamp: 'a'.repeat(64),
          risk:{score:60,level:'HIGH',scanned:true,requiresReview:true,reasons:[{text:'Chuyển khoản trước để giữ chỗ.'}]},
          offer: 'QA1514 · Lý 11',
          hours: 'T3 19:30–21:00',
          money: '400.000 đ/buổi',
          fee: 0,
          draft: 'Em xin đăng ký lớp QA1514.',
        };
      assert.equal(q.reviewedRisk,true);
      assert.equal(q.confirmTerms, true);
      assert.equal(q.submittedManually, true);
      return { status: 'WAITING', until: new Date().toISOString() };
    }
    if (b.action === 'feedback') {
      assert.equal(b.id, localDecision);
      assert.equal(b.version, labelVersion);
      label = b.choice === 'UNDO' ? null : b.choice;
      return { version: ++labelVersion };
    }
    if (b.action === 'history')
      return {
        items: [
          {
            id: localDecision,
            at: Date.now(),
            status: 'MATCHED',
            subject: 'Lý',
            grade: 11,
            code: 'QA1514',
            quick: true,
            pay: 400000,
            mode: 'ONLINE',
            notes: ['EXAM'],
            reasons: [],
            preference: { version: labelVersion, choice: label, score: 74, liked: 3, count: 3 },
          },
          {
            id: sampleId,
            at: Date.now(),
            status: 'REJECTED',
            subject: 'Toán',
            grade: 10,
            code: 'GS153',
            pay: 125000,
            mode: 'ONLINE',
            reasons: ['Thực nhận thấp'],
          },
        ],
        next: null,
      };
    if (b.action === 'profiles')
      return { version: 3, enabled: false, ranking: 'NET', profiles: savedProfile ? [savedProfile] : [] };
    if (b.action === 'save') {
      savedProfile = b.profile;
      return { version: 4 };
    }
    if (b.action === 'calendar')
      return {
        from: '2026-12-21',
        to: '2026-12-27',
        events: [{ date: '2026-12-22', start: 720, end: 810, kind: 'LESSON' }],
      };
    if (b.action === 'income')
      return {
        period: '2026-12',
        projectedVnd: '750000',
        earnedVnd: '250000',
        elapsedVnd: '250000',
        estimatedDueVnd: '250000',
        complete: true,
      };
    if (b.action === 'pause') {
      assert.equal(b.confirm, true);
      mobileSession.worker = false;
      return { paused: true };
    }
    if (b.action === 'system')
      return {
        ...mobileSession,
        selected: 1,
        phase: 'WATCHING',
        enabled: true,
        bot: true,
        matched: 4,
        received: 7,
        duplicates: 2,
        errors: 0,
      };
    throw Error('unexpected action');
  },
  mode: 'DEMO',
  origin,
  allowed: () => true,
  store: { load: () => null, save() {} },
  provider: {
    generate: () => ({ publicKey: publicKey() }),
    send: async (x) => {
      sent.push(x);
      return { status: 201 };
    },
  },
});
const mobile = phoneServer(origin, hub);
await start(mobile, port);
const wid = randomUUID(),
  access = 'a.' + wid + '.' + 'x'.repeat(43);
const api = createServer((req, res) => {
  const path = req.url.split('?')[0].slice(8);
  function send(obj, status = 200) {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(obj));
  }
  if (path === 'auth/login')
    return send({ accessToken: access, refreshToken: 'r.' + wid + '.' + 'b'.repeat(43), expiresIn: 900 });
  if (req.headers.authorization !== 'Bearer ' + access) return send({}, 401);
  if (path === 'users/me') return send({ email: 'demo@example.invalid' });
  if (path === 'workspaces')
    return send({ items: [{ id: wid, kind: 'PERSONAL', role: 'OWNER', name: 'QA' }] });
  if (req.headers['x-workspace-id'] !== wid) return send({}, 403);
  if (path === 'integrations/zalo/personal')
    return send({ storage: {}, enabled: true, phase: 'WATCHING', qr: 'NEVER_EXPOSE' });
  if (path === 'finance/dashboard')
    return send({ period: '2026-12', projectedVnd: '0', earnedVnd: '0', remainingVnd: '0' });
  return send({ items: [] });
});
process.env.G158_MODE = 'DEMO';
process.env.G158_PERSISTENT = 'true';
const web = createWeb({
    apiPort: await start(api),
    phoneAdmin: async (input) => ({
      ...hub.admin(input),
      monitor: { canArm: true, armed: false, phase: 'WATCHING', selected: 1, route: null },
    }),
  }),
  url = loop(await start(web));
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-background-networking'],
  });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  for (const page of [desktop, phone]) {
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
  }
  await desktop.goto(url);
  await desktop.locator('input[name=email]').fill('demo@example.invalid');
  await desktop.locator('input[name=password]').fill('synthetic-only');
  await desktop.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await desktop.locator('#nav [data-page=phone]').click();
  await desktop.getByText('Tạo mã ghép', { exact: true }).click();
  const code = (
    await desktop
      .locator('h2')
      .filter({ hasText: /^\d{4} \d{4}$/ })
      .innerText()
  ).replace(' ', '');
  await phone.addInitScript(
    (sub) => {
      Object.defineProperty(window, 'Notification', {
        value: { permission: 'granted', requestPermission: async () => 'granted' },
      });
      const subscription = { toJSON: () => sub, unsubscribe: async () => true };
      Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
        value: { subscribe: async () => subscription, getSubscription: async () => subscription },
      });
    },
    {
      endpoint: 'https://web.push.apple.com/FAKE_DEVICE_1511',
      keys: { auth: randomBytes(16).toString('base64url'), p256dh: publicKey() },
    }
  );
  await phone.goto(origin);
  await phone.locator('input').fill(code);
  await phone.getByText('Ghép và bật thông báo').click();
  await phone.getByText('Đã ghép thành công').waitFor();
  await desktop.locator('#reload').click();
  await desktop.getByText('Gửi thử', { exact: true }).click();
  await desktop.getByText(/Đã xếp hàng gửi thử/).waitFor();
  await hub.pump();
  assert.equal(sent[0].payload.test, true);
  const id = randomUUID();
  hub.enqueue(
    [
      {
        id,
        subject: 'Toan',
        grade: 11,
        code: 'BH157',
        pay: 350000,
        score: 100,
        mode: 'ONLINE',
        schedule: [{ weekday: 1, start: 1170, end: 1260 }],
      },
    ],
    {}
  );
  await hub.pump();
  const sw = phone.context().serviceWorkers()[0];
  assert.ok(sw);
  await sw.evaluate(async (payload) => {
    let display;
    self.registration.showNotification = async (title, options) => {
      display = { title, options };
    };
    self.dispatchEvent(new PushEvent('push', { data: JSON.stringify(payload) }));
    if (!display || display.options.data.id !== payload.id) throw Error('push event');
    const client = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    client.postMessage({ type: 'open', id: display.options.data.id });
  }, sent[1].payload);
  await phone.getByText('Toán 11 · BH157', { exact: true }).waitFor();
  assert.equal(await phone.locator('article').count(), 1);
  assert.ok((await phone.locator('article').innerText()).includes('19:30–21:00'));
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (process.env.PHONE_QA_SCREEN) {
    await phone.screenshot({ path: process.env.PHONE_QA_SCREEN + '-mobile.png' });
    await desktop.screenshot({ path: process.env.PHONE_QA_SCREEN + '-admin.png' });
  }
  const fit = async () =>
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.getByText('☆ Lưu lớp', { exact: true }).click();
  await phone.getByText('★ Đã lưu', { exact: true }).waitFor();
  await phone.reload();
  await phone.locator('article').waitFor();
  await phone.getByText(/Tất cả thông báo/).click();
  await phone.getByText('Thông báo thử', { exact: true }).click();
  await phone.getByText(/Bạn đã mở đúng/).waitFor();
  const tab = async (label) => phone.locator('nav').getByText(label, { exact: true }).click();
  await tab('Lớp');
  await phone.getByText('Chưa cấp quyền', { exact: true }).waitFor();
  await phone.getByText('★ Đã lưu · 1').click();
  await phone.getByText('Toán 11 · BH157', { exact: true }).waitFor();
  await desktop.getByText(/Quyền điện thoại ·/).click();
  for (const name of [
    'Xem lịch sử và lý do lọc',
    'Đánh giá lớp cho AI',
    'Đăng ký nhanh và giữ lịch',
    'Xem lịch dạy và giờ bận',
    'Xem tổng thu nhập',
    'Sửa hồ sơ lọc',
    'Dừng Worker từ xa',
    'Nhận cảnh báo vận hành',
  ]) {
    await desktop.getByLabel(name, { exact: true }).check();
  }
  desktop.once('dialog', (d) => d.accept());
  await desktop.getByText('Lưu quyền', { exact: true }).click();
  await desktop.getByText(/Đã cập nhật quyền/).waitFor();
  await phone.getByText('Tất cả lớp', { exact: true }).click();
  await phone.getByText('Thực nhận thấp', { exact: true }).waitFor();
  await fit();
  await phone.getByLabel('Sắp xếp', { exact: true }).selectOption('preference');
  await phone.getByText('Điểm sở thích · 74/100', { exact: true }).waitFor();
  await phone.getByText('Luyện thi', { exact: true }).waitFor();
  for (const [button, expected] of [
    ['Muốn nhận', 'LIKE'],
    ['Bỏ qua', 'SKIP'],
    ['Gỡ đánh giá', null],
  ]) {
    await phone.getByRole('button', { name: button, exact: true }).click();
    if (expected) await phone.locator('button[aria-pressed=true]').filter({ hasText: button }).waitFor();
    else await phone.getByText('Gỡ đánh giá', { exact: true }).waitFor({ state: 'detached' });
    assert.equal(label, expected);
    await fit();
  }
  console.log('G15.14 Chromium phone preference score, grant, LIKE, SKIP, UNDO PASS');
  await phone.getByText('Đăng ký nhanh', { exact: true }).click();
  await phone.getByText('Kiểm tra lịch và tạo nháp', { exact: true }).click();
  await phone.getByLabel('Nội dung phản hồi', { exact: true }).waitFor();
  assert.match(await phone.getByLabel('Nội dung phản hồi', { exact: true }).inputValue(), /QA1514/);
  await fit();
  await phone.getByText('Rủi ro · Cao · 60/100',{exact:true}).waitFor();
  await phone.getByLabel('Tôi đã đọc cảnh báo và xác minh điều kiện nhận lớp.').check();
  phone.once('dialog', (d) => d.accept());
  await phone.getByText('Đã gửi trên Zalo · giữ lịch', { exact: true }).click();
  await phone.getByText('Đang chờ', { exact: true }).waitFor();
  console.log('G15.16 Chromium phone preview and manual confirmation PASS');
  await phone.locator('input[type=search]').fill('toan');
  await phone.getByText('Toán 10 · GS153', { exact: true }).waitFor();
  await phone.getByLabel('Kết quả', { exact: true }).selectOption('MATCHED');
  await phone.getByText('Chưa có lớp đáp ứng bộ lọc.').waitFor();
  await tab('Lịch & tiền');
  await phone.getByText('12:00 – 13:30').waitFor();
  await fit();
  await phone.getByText('Thu nhập', { exact: true }).click();
  await phone.getByText('Dự kiến cả tháng').waitFor();
  await fit();
  await tab('Bộ lọc');
  await phone.getByText('+ Tạo hồ sơ').click();
  await phone.getByLabel('Tên hồ sơ').fill('Hồ sơ Demo');
  await phone.getByLabel('Toán', { exact: true }).check();
  await phone.getByLabel('Tối thiểu đ/buổi').fill('170000');
  await fit();
  phone.once('dialog', (d) => d.accept());
  await phone.getByText('Lưu hồ sơ', { exact: true }).click();
  await phone.getByText('Hồ sơ Demo · Bật').waitFor();
  assert.equal(savedProfile.minSession, 170000);
  assert.deepEqual(savedProfile.subjects, ['Toan']);
  await tab('Hệ thống');
  await phone.getByText('Đang theo dõi', { exact: true }).waitFor();
  await fit();
  if (process.env.PHONE_QA_SCREEN)
    await phone.screenshot({ path: process.env.PHONE_QA_SCREEN + '-system.png', fullPage: true });
  phone.once('dialog', (d) => d.accept());
  await phone.getByText('Dừng Worker', { exact: true }).click();
  await phone.getByText('Worker đã dừng').waitFor();
  assert.equal(mobileSession.worker, false);
  console.log(
    'G15.12 + G15.13 Chromium UI permissions, stars, history, filter, calendar, income, profiles and remote stop PASS'
  );
  await desktop.locator('input[name=priorityOnly]').check();
  await desktop.getByText('Lưu điều kiện', { exact: true }).click();
  await desktop.getByText(/Đã lưu. Các lượt/).waitFor();
  assert.equal(hub.admin().policy.priorityOnly, true);
  desktop.once('dialog', (d) => d.accept());
  await desktop.getByText('Thu hồi', { exact: true }).click();
  await desktop.getByText('Chưa có điện thoại được ghép.').waitFor();
  await phone.locator('#reload').click();
  await phone.getByText(/Quyền xem đã hết hạn/).waitFor();
  assert.deepEqual(errors, []);
  console.log('G15.11 Chromium desktop + mobile, SW synthetic push, class detail, restart and revoke PASS');
} finally {
  await browser?.close();
  await Promise.all([stop(api), stop(mobile), stop(web), hub.close()]);
}
