import { sample1510 } from './advanced-sample.js';
import { batch159, offline159, sample1514 } from './examples.js';

const statuses = { MATCHED: 'Phù hợp', REVIEW: 'Cần xem lại', REJECTED: 'Đã loại' };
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
  Cpp: 'C++',
};
const factors = {
  class: 'Lớp',
  profile: 'Gia sư',
  place: 'Hình thức',
  time: 'Lịch',
  pay: 'Học phí',
  fee: 'Phí',
};
const reasons = {
  SPELLING_REVIEW: 'Có thể tên môn bị gõ sai. Đối chiếu lại môn và khối trước khi nhận.',
  CHECK_INTENT: 'Có thể đây là lời tìm việc hoặc câu hỏi. Xác nhận có lớp đang tuyển.',
  CENTER_BLOCKED: 'Nguồn này nằm trong danh sách cần tránh.',
  ZONE_UNKNOWN: 'Chưa xác định được một khu vực đã khai báo. Kiểm tra mục Di chuyển.',
  DISTANCE_LIMIT: 'Quãng đường một chiều vượt giới hạn của hồ sơ.',
  NET_LIMIT: 'Tiền thực nhận mỗi buổi thấp hơn ngưỡng sau khi trừ phí và đi lại.',
  NET_UNKNOWN: 'Chưa đủ thông tin để so mức thực nhận mỗi buổi.',
  NEGATIVE_NET: 'Chi phí cao hơn thu nhập của buổi dạy.',
  CLASS_LOCATION_UNKNOWN: 'Cần xác nhận vị trí của buổi học liền kề để kiểm tra đường đi.',
  COMMUTE_CONFLICT: 'Không đủ thời gian di chuyển và nghỉ giữa hai buổi.',
  STOPPED: 'Bot đang tắt.',
  GROUP_NOT_ALLOWED: 'Nhóm chưa được chọn trong Kết nối nguồn tin.',
  SENDER_NOT_ALLOWED: 'Người đăng nằm ngoài danh sách đã chọn.',
  SUBJECT: 'Môn học nằm ngoài bộ lọc.',
  GRADE: 'Khối lớp nằm ngoài bộ lọc.',
  ROLE: 'Đối tượng gia sư không phù hợp.',
  GENDER: 'Giới tính không phù hợp.',
  EXPERIENCE: 'Chưa đủ số năm kinh nghiệm.',
  MODE: 'Hình thức dạy nằm ngoài bộ lọc.',
  AREA: 'Khu vực nằm ngoài phạm vi dạy.',
  TRAVEL_REVIEW: 'Kiểm tra quãng đường di chuyển.',
  AREA_UNKNOWN: 'Cần đối chiếu khu vực dạy.',
  FEE_LIMIT: 'Phí nhận lớp vượt mức tối đa.',
  PAY_LIMIT: 'Học phí thấp hơn mức tối thiểu theo buổi hoặc giờ.',
  MIN_MONTH: 'Mức lương tháng thấp hơn yêu cầu.',
  FEE_ASSUMED: 'Chưa có mức phí xác nhận. Hãy hỏi lại người đăng.',
  AMBIGUOUS_FEE: 'Chưa xác định được một mức phí phần trăm.',
  PAY_NOT_COMPARABLE: 'Thiếu dữ liệu để quy đổi học phí.',
  MONTH_NOT_COMPARABLE: 'Chưa có mức lương theo tháng.',
  AMBIGUOUS_PAY_RANGE: 'Tin đưa ra khoảng giá. Cần xác nhận học phí cụ thể.',
  PAY_ESTIMATE: 'Mức học phí chỉ là ước tính.',
  PAY_AMBIGUOUS: 'Cần xác nhận một mức học phí áp dụng.',
  NO_FULL_SCHEDULE: 'Không xếp đủ lịch trong 28 ngày tới.',
  CONFLICTING_SCHEDULE: 'Có nhiều cách hiểu về ngày, số buổi hoặc thời lượng.',
  CHECK_SCHEDULE: 'Chưa đủ thông tin để đối chiếu lịch.',
  CALENDAR_INCOMPLETE_OR_CONFLICT: 'Lịch dạy còn thiếu hoặc có xung đột.',
  PROPOSED_SCHEDULE: 'Cần xác nhận lịch đề xuất.',
  INVALID_TIME: 'Giờ học không hợp lệ.',
  MISSING_COUNT: 'Chưa rõ số buổi mỗi tuần.',
  MISSING_DURATION: 'Chưa rõ thời lượng mỗi buổi.',
  MISSING_TIME: 'Thiếu giờ cụ thể.',
  MISSING_SCHEDULE: 'Chưa xác định đủ ngày và giờ.',
  AMBIGUOUS_TIME: 'Khung giờ chưa rõ.',
  MISSING_CODE: 'Thiếu mã lớp.',
  MISSING_PAY: 'Chưa nhận diện được học phí và đơn vị.',
  MISSING_SUBJECT: 'Chưa nhận diện được môn.',
  MISSING_MODE: 'Chưa xác định hình thức dạy.',
  GRADE_UNKNOWN: 'Chưa xác định khối lớp.',
  AMBIGUOUS_GRADE: 'Có nhiều khối lớp.',
  MULTI_SUBJECT_TERMS: 'Nhiều môn dùng chung điều kiện. Kiểm tra học phí từng môn.',
  REVIEW_MODE: 'Xác nhận lại hình thức học.',
  REVIEW_REQUIREMENT: 'Có yêu cầu đặc biệt hoặc mâu thuẫn. Đọc lại tin gốc.',
  CLOSED_LISTING: 'Tin có dấu hiệu đã chốt hoặc ngừng tuyển.',
  PROFILE_GENDER_MISSING: 'Hồ sơ chưa chọn giới tính.',
  PROFILE_SUBJECTS_MISSING: 'Chưa cấu hình môn dạy.',
  PROFILE_ROLE_MISSING: 'Chưa cấu hình đối tượng gia sư.',
};
const day = (n) => (n === 7 ? 'CN' : 'T' + (n + 1));
function payText(d, money) {
  if (!d.pay) return 'Chưa rõ';
  const p = d.pay,
    unit =
      { HOUR: '/giờ', BUNDLE: ' / ' + p.count + ' buổi', SESSION: '/buổi', MONTH: '/tháng' }[p.unit] || '';
  return (
    money(p.amount) +
    unit +
    (p.unit !== 'SESSION' && d.perSession ? ' · ' + money(d.perSession) + '/buổi' : '')
  );
}
function explanation(d) {
  const codes = [...(d.rejected ?? []), ...(d.review ?? [])];
  const drop = new Set();
  if (codes.some((r) => ['AMBIGUOUS_PAY_RANGE', 'MISSING_PAY'].includes(r))) drop.add('PAY_AMBIGUOUS');
  if (
    codes.some((r) =>
      ['AMBIGUOUS_TIME', 'MISSING_DURATION', 'MISSING_TIME', 'CONFLICTING_SCHEDULE'].includes(r)
    )
  )
    drop.add('MISSING_SCHEDULE');
  if (codes.includes('AMBIGUOUS_GRADE')) drop.add('GRADE_UNKNOWN');
  if (codes.includes('AMBIGUOUS_FEE')) drop.add('FEE_ASSUMED');
  if (codes.includes('CHECK_SCHEDULE') && codes.length > 1) drop.add('CHECK_SCHEDULE');
  return [...new Set(codes)].filter((r) => !drop.has(r)).map((r) => reasons[r] ?? r);
}
const hints = {
  PEDAGOGY: 'Sư phạm / đúng ngành',
  CERTIFICATE: 'Bằng cấp hoặc chứng chỉ',
  LANGUAGE: 'Chương trình quốc tế / song ngữ',
  TRIAL: 'Dạy thử',
  DEPOSIT: 'Đề cập đặt cọc hoặc trả trước',
  EXAM: 'Luyện thi',
  EQUIPMENT: 'Yêu cầu thiết bị',
  GROUP: 'Nhiều học sinh',
  SUPPORT: 'Cần hỗ trợ riêng',
  PREFERENCE: 'Có ưu tiên',
  CONDITION: 'Điều kiện riêng',
};
const factorsAI = {
  subject: 'môn',
  grade: 'khối',
  mode: 'hình thức',
  pay: 'học phí',
  fee: 'phí nhận lớp',
  schedule: 'lịch',
};
export async function learningBox({ api, el, button, block, message, render, notice }) {
  let s;
  try {
    s = await api('GET', 'tutor-bot/learning');
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  if (typeof s?.enabled !== 'boolean') return null;
  const actions = el('div', undefined, 'tx-tools');
  async function change(data) {
    await api('POST', 'tutor-bot/learning', { body: { ...data, version: s.version } });
    await render();
    notice('Đã cập nhật tùy chọn học cục bộ.');
  }
  actions.append(
    button(
      s.enabled ? 'Tạm dừng học' : 'Bật học từ phản hồi',
      async () => {
        if (
          !s.enabled &&
          !confirm('Lưu lựa chọn của bạn trên máy này để tính điểm sở thích? Có thể xóa trong Lịch sử Bot.')
        )
          return;
        await change({ action: 'toggle', enabled: !s.enabled });
      },
      true
    )
  );
  if (s.count)
    actions.append(
      button('Xóa phản hồi', async () => {
        if (confirm('Xóa toàn bộ phản hồi và tắt học? Lịch sử lớp được giữ nguyên.'))
          await change({ action: 'clear', confirm: true });
      })
    );
  const summary = el('div', undefined, 'ai14-stats');
  for (const [value, caption] of [
    [s.liked, 'Muốn nhận'],
    [s.skipped, 'Bỏ qua'],
    [s.count + ' / ' + s.limit, 'Đã lưu'],
  ]) {
    const cell = el('div');
    cell.append(el('strong', value), el('span', caption));
    summary.append(cell);
  }
  return block(
    'AI cục bộ · ' + (s.enabled ? 'Đang học' : 'Đã tắt học'),
    message(
      'Chọn lớp để dạy AI nhận ra sở thích. Cần ít nhất 3 lớp tương tự khác đã đánh giá. Điểm sở thích chỉ để so sánh. Các nút phản hồi không nhận lớp, gửi tin hay thay đổi điều kiện báo lớp.'
    ),
    summary,
    actions
  );
}
export function decisionCard(x, { el, money, clock, button, api, render, notice }) {
  const a = x.analysis,
    d = x.decision,
    card = el('div', undefined, 'tx-card');
  card.dataset.state = d.status;
  const top = el('div', undefined, 'tx-head');
  const title = [subjects[x.subject] || x.subject || 'Chưa rõ môn', a.grade].filter(Boolean).join(' ');
  top.append(
    el('strong', title),
    el('span', x.code || x.listing?.code || 'Chưa có mã', 'tx-code'),
    el('span', statuses[d.status] || d.status, 'tx-state'),
    el('strong', a.score + '/100', 'tx-score')
  );
  card.append(top);if(x.risk)card.append(riskCard(el,x.risk));
  const facts = el('div', undefined, 'tx-facts');
  const fact = (label, value) => {
    const f = el('div');
    f.append(el('small', label), el('span', value));
    facts.append(f);
  };
  const hours = d.schedule
    ?.map((t) => day(t.weekday) + ' ' + clock(t.start) + '–' + clock(t.end))
    .join(' · ');
  const needs = [
    a.roles.join(' / '),
    a.gender === 'NAM' ? 'Nam' : a.gender === 'NU' ? 'Nữ' : '',
    a.years ? a.years + ' năm kinh nghiệm' : a.experience ? 'Có kinh nghiệm' : '',
    ...a.denied.map((r) => 'Không nhận ' + r),
    ...(a.excludedGender || []).map((g) => (g === 'NAM' ? 'Không nhận nam' : 'Không nhận nữ')),
  ].filter(Boolean);
  const ambiguousFee = d.review.includes('AMBIGUOUS_FEE');
  fact('Học phí', payText(d, money));
  fact(
    'Phí nhận lớp',
    ambiguousFee
      ? 'Chưa rõ'
      : a.fee === null
        ? 'Chưa ghi · tạm tính ' + d.fee + '%'
        : a.fee === 0
          ? 'Miễn phí'
          : a.fee + '%'
  );
  fact(
    'Hình thức',
    [{ ONLINE: 'Trực tuyến', OFFLINE: 'Trực tiếp', UNKNOWN: 'Chưa rõ' }[a.mode], a.area]
      .filter(Boolean)
      .join(' · ')
  );
  fact('Yêu cầu', needs.join(' · ') || 'Chưa nêu cụ thể');
  fact(
    'Thời lượng',
    [a.count ? a.count + ' buổi/tuần' : '', a.duration ? a.duration + ' phút/buổi' : '']
      .filter(Boolean)
      .join(' · ') || 'Chưa rõ'
  );
  fact('Lịch đối chiếu', hours || a.days.map(day).join(', ') || 'Chưa rõ');
  card.append(facts);
  if (x.advanced) {
    const v = x.advanced,
      n = v.income,
      f = v.floors;
    const net = el('div', undefined, 'ap-net');
    const profile = el('strong', v.profile);
    const policy = { PREFER: 'Nguồn ưu tiên', BLOCK: 'Nguồn cần tránh', NORMAL: 'Nguồn thường' }[v.policy];
    const summary =
      n.net !== null
        ? money(n.net) + '/buổi'
        : n.monthly !== null
          ? money(n.monthly) + '/tháng sau phí'
          : 'Chưa đủ dữ liệu';
    net.append(
      el('small', 'Hồ sơ · ' + policy),
      profile,
      el('small', n.monthly !== null ? 'Chưa trừ đi lại' : 'Thực nhận ước tính'),
      el('strong', summary)
    );
    card.append(net);
    const info = el('details', undefined, 'ap-calculation');
    info.append(el('summary', 'Cách tính thu nhập và điều kiện'));
    const line = (text) => info.append(el('p', text));
    if (n.gross !== null) {
      line(
        'Mỗi buổi lấy ' +
          money(n.gross) +
          ' trừ phí phân bổ ' +
          money(n.placement) +
          ' và tiền đi lại hai chiều ' +
          money(n.travel) +
          '.'
      );
      if (n.netHourly !== null)
        line('Thực nhận theo giờ kể cả thời gian đi lại khoảng ' + money(n.netHourly) + '.');
      if (n.net28 !== null)
        line('Ước tính ' + n.count + ' buổi trong 28 ngày đầu được ' + money(n.net28) + '.');
    }
    if (n.monthly !== null)
      line('Lương tháng sau phí chưa trừ tiền di chuyển. Không tự quy đổi thành số buổi.');
    if (v.km !== null && a.mode === 'OFFLINE')
      line('Từ nhà đến lớp dự kiến ' + v.km + ' km, ' + v.minutes + ' phút một chiều.');
    if (v.transfer) {
      const t = v.transfer;
      const direction = t.direction === 'BEFORE' ? 'trước' : 'sau';
      const way = { HOME: 'từ hoặc về nhà', VIA_HOME: 'ước tính qua nhà', DIRECT: 'theo tuyến đã khai báo' }[
        t.method
      ];
      if (t.minutes !== null)
        line(
          'Ngày ' +
            t.date +
            ' · ' +
            direction +
            ' buổi học còn ' +
            t.available +
            ' phút, cần ' +
            t.required +
            ' phút gồm ' +
            t.minutes +
            ' phút đi lại ' +
            way +
            '.'
        );
    }
    line(
      'Ngưỡng áp dụng từ hồ sơ và ' +
        f.applied +
        ' quy tắc riêng gồm ' +
        money(f.minSession) +
        '/buổi, ' +
        money(f.minHourly) +
        '/giờ, ' +
        money(f.minMonth) +
        '/tháng và thực nhận ' +
        money(f.minNet) +
        '/buổi.'
    );
    line(
      'Phí phần trăm được phân bổ theo thu nhập kỳ đầu. Chi phí và thời gian khứ hồi được tính theo khu vực đã nhập. Ước tính này không tạo giao dịch tài chính.'
    );
    for (const y of v.comparisons) {
      const reason = y.reasons.map((r) => reasons[r] || r).join(' ');
      line(y.name + ' · ' + statuses[y.status] + ' · ' + y.score + '/100 ' + reason);
    }
    card.append(info);
  }
  const info = a.insight;
  if (info) {
    const box = el('div', undefined, 'ai14-info');
    const label = {
      SEEKER: 'Có dấu hiệu tìm việc',
      CHAT: 'Có thể là trao đổi',
      OFFER: 'Có dấu hiệu tuyển gia sư',
      UNKNOWN: 'Chưa rõ ý định',
    }[info.category];
    const flags = [
      label,
      info.expanded ? 'Đã chuẩn hóa cách viết' : '',
      info.spell ? 'Đã gợi ý tên môn' : '',
      info.window ? 'Bài đăng nêu khung giờ' : '',
      ...(info.conditions || []).map((k) => hints[k]),
      info.fixedFee ? 'Phí theo số tiền · ' + money(info.fixedFee) + ' · cần xác nhận' : '',
    ].filter(Boolean);
    box.append(el('strong', 'Phân tích cục bộ'), el('span', flags.join(' · ')));
    const positive = a.criteria.filter((c) => c.ok && !a.blocked).map((c) => factors[c.key]);
    if (positive.length) box.append(el('small', 'Đạt tiêu chí · ' + positive.join(' · ')));
    if (info.conditions.includes('DEPOSIT'))
      box.append(el('p', 'Kiểm tra bên đăng và điều kiện hoàn phí trước khi cân nhắc chuyển tiền.'));
    card.append(box);
  }
  if (x.sources?.length)
    card.append(
      el(
        'small',
        x.sources
          .map(
            (s) =>
              s.name +
              ' · ' +
              { PREFER: 'Ưu tiên', BLOCK: 'Chặn', NORMAL: 'Bình thường' }[s.policy] +
              (s.stars ? ' · ' + s.stars + '★' : '')
          )
          .join(' / ')
      )
    );
  const pref = x.preference;
  if (pref) {
    const box = el('div', undefined, 'ai14-choice');
    const rating =
      pref.score === null
        ? 'Chưa đủ mẫu tương tự · ' + pref.count + '/3'
        : 'Điểm sở thích · ' + pref.score + '/100';
    box.append(el('strong', rating));
    if (pref.score !== null)
      box.append(
        el(
          'span',
          'Bạn muốn nhận ' +
            pref.liked +
            '/' +
            pref.count +
            ' lớp tương tự. Điểm dựa nhiều vào ' +
            pref.similar.map((k) => factorsAI[k]).join(', ') +
            '.'
        )
      );
    if (x.id && button && api) {
      const tools = el('div', undefined, 'tx-tools');
      for (const [choice, label] of [
        ['LIKE', 'Muốn nhận'],
        ['SKIP', 'Bỏ qua'],
        ['UNDO', 'Gỡ đánh giá'],
      ]) {
        if (choice === 'UNDO' && !pref.choice) continue;
        const action = button(
          label,
          async () => {
            if (pref.choice === choice) return;
            try {
              await api('POST', 'tutor-bot/learning', {
                body: { action: 'feedback', version: pref.version, id: x.id, choice },
              });
            } catch (e) {
              if (e.status === 409) {
                await render();
                throw Error('Phản hồi đã thay đổi. Kiểm tra lại trước khi chọn.');
              }
              throw e;
            }
            await render();
            notice('Đã cập nhật phản hồi cục bộ. Không gửi yêu cầu nhận lớp.');
          },
          pref.choice === choice
        );
        action.setAttribute('aria-pressed', String(pref.choice === choice));
        tools.append(action);
      }
      box.append(tools);
    }
    card.append(box);
  }
  const why = explanation(d);
  if (why.length) card.append(el('p', why.join(' '), 'tx-why'));
  else card.append(el('p', 'Đạt các điều kiện đã đặt. Lịch trống trong 28 ngày đối chiếu.', 'tx-why'));
  const score = el('details', undefined, 'tx-points');
  score.append(el('summary', 'Cách tính điểm'));
  score.append(
    el(
      'p',
      a.blocked
        ? 'Lớp đã đóng hoặc nguồn bị chặn nên điểm bằng 0.'
        : 'Mỗi tiêu chí được tính đủ điểm khi đáp ứng bộ lọc và không cần kiểm tra thêm. Điểm chỉ hỗ trợ so sánh.'
    )
  );
  score.append(
    el(
      'p',
      a.criteria
        .map((c) => factors[c.key] + ' ' + (c.ok && !a.blocked ? c.points : 0) + '/' + c.points)
        .join(' · ')
    )
  );
  card.append(score);
  return card;
}

export async function analysisView(ctx) {
  const { api, el, button, fields, block, message, detail } = ctx;
  const config = await api('GET', 'tutor-bot/config').catch((e) => {
    if (e.status !== 404) throw e;
    return null;
  });
  const cfg = config?.settings;
  const result = el('div', undefined, 'tx-results');
  result.setAttribute('aria-live', 'polite');
  const form = fields(
    [
      ['group', 'ID nhóm', 'text', cfg?.groups?.[0] || 'demo-g159'],
      ['sender', 'ID người đăng', 'text', cfg?.senders?.[0] || 'demo-user'],
      ['message', 'Tin đăng', 'textarea'],
    ],
    'Phân tích',
    async (data) => {
      result.replaceChildren();
      const response = await api('POST', 'tutor-bot/simulate', { body: data });
      const list = response.items;
      if (!list.length) {
        result.append(message('Chưa tìm thấy lớp. Hãy thử tin có tên môn và lịch học.'));
        return;
      }
      const tabs = el('div', undefined, 'tx-tabs');
      const cards = el('div', undefined, 'tx-results');
      let personalOrder = false,
        selected = '';
      function show(status) {
        selected = status;
        for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.kind === status));
        cards.replaceChildren();
        const visible = list.filter((item) => !status || item.decision.status === status);
        if (personalOrder)
          visible.sort(
            (a, b) =>
              Object.keys(statuses).indexOf(a.decision.status) -
                Object.keys(statuses).indexOf(b.decision.status) ||
              (b.preference?.score ?? -1) - (a.preference?.score ?? -1)
          );
        for (const x of visible) {
          const card = x.analysis
            ? decisionCard(x, ctx)
            : el('div', x.listing?.code || 'Tin đăng', 'tx-card');
          const footer = el('div', undefined, 'tx-tools');
          const d = x.decision;
          const canDraft =
            x.listing?.code &&
            x.subject &&
            d.status !== 'REJECTED' &&
            (!x.analysis ||
              (d.schedule && d.review.every((r) => r === 'TRAVEL_REVIEW' || r === 'PROPOSED_SCHEDULE'))) &&
            list.filter((y) => y.listing?.code === x.listing.code && y.subject === x.subject).length === 1;
          if (canDraft)
            footer.append(
              button('Tạo nháp phản hồi', async () => {
                if (!confirm('Tạo bản nháp nội bộ?')) return;
                const draft = await api('POST', 'tutor-bot/draft', {
                  body: { ...data, code: x.listing.code, subject: x.subject, confirm: true },
                });
                if (
                  draft.status !== 'DRAFT_ONLY' ||
                  draft.delivered !== false ||
                  draft.externalActions !== false
                )
                  throw Error('Phản hồi không hợp lệ.');
                const t = el('textarea');
                t.rows = 5;
                t.readOnly = true;
                t.value = draft.text;
                card.querySelector('.tx-draft')?.remove();
                const box = el('div', undefined, 'tx-draft');
                box.append(message('Bản nháp chưa gửi. Kiểm tra nội dung trước khi sử dụng.'), t);
                card.append(box);
                t.focus();
                t.select();
              })
            );
          footer.append(detail(x));
          card.append(footer);
          cards.append(card);
        }
      }
      for (const [kind, title] of [['', 'Tất cả'], ...Object.entries(statuses)]) {
        const n = kind ? list.filter((x) => x.decision.status === kind).length : list.length;
        if (!n) continue;
        const b = button(title + ' (' + n + ')', () => show(kind));
        b.dataset.kind = kind;
        tabs.append(b);
      }
      result.append(
        el('h2', (response.totalPosts ?? list.length) + ' tin lớp · ' + list.length + ' kết quả'),
        tabs,
        cards
      );
      if (list.some((x) => x.preference?.score != null)) {
        const sort = button('Ưu tiên điểm sở thích', () => {
          personalOrder = !personalOrder;
          sort.textContent = personalOrder ? 'Trở về thứ tự bộ lọc' : 'Ưu tiên điểm sở thích';
          show(selected);
        });
        result.insertBefore(sort, cards);
      }
      show('');
    }
  );
  form.className = 'tx-form';
  const input = form.elements.namedItem('message');
  input.placeholder = 'Dán tối đa 12 tin lớp. Mỗi lớp nên bắt đầu bằng mã riêng trên một dòng mới.';
  input.rows = 7;
  const clear = () => result.replaceChildren();
  form.addEventListener('input', clear);
  const tools = el('div', undefined, 'tx-tools');
  function sample(text) {
    if (input.value.trim() && !confirm('Thay nội dung đang nhập bằng tin mẫu?')) return;
    input.value = text;
    clear();
    input.focus();
  }
  tools.append(
    button('Mẫu AI 6 lớp', () => sample(sample1514), true),
    button('Mẫu 5 lớp nâng cao', () => sample(sample1510)),
    button('Mẫu 3 lớp', () => sample(batch159)),
    button('Mẫu trực tiếp', () => sample(offline159)),
    button('Xóa nội dung', () => {
      input.value = '';
      clear();
      input.focus();
    })
  );
  const panel = block(
    'Phân tích tin thủ công',
    message(
      'G15.14 · AI cục bộ · ' +
        (cfg?.advanced?.enabled
          ? 'Đang so ' + cfg.advanced.profiles.filter((p) => p.enabled).length + ' hồ sơ nâng cao. '
          : 'Đang dùng bộ lọc cơ bản. ') +
        'Nội dung thử không được ghi vào lịch sử hay gửi lên Zalo.'
    ),
    tools,
    form
  );
  if (!cfg?.groups?.length)
    panel.insertBefore(
      message('Chưa chọn nhóm. Hãy chọn nhóm trong Kết nối nguồn tin trước để thử đúng bộ lọc nguồn.'),
      tools
    );
  else
    panel.insertBefore(
      message('Đã điền nguồn đầu tiên trong bộ lọc. Bạn có thể đổi ID để thử nguồn khác.'),
      tools
    );
  return [panel, result];
}

export function riskCard(el,r){
 const box=el('div',undefined,'m22-risk');
 box.dataset.risk=r.level;
 const category={LOW:'Thấp',CHECK:'Cần kiểm tra',HIGH:'Cao',UNKNOWN:'Chưa rõ'}[r.level];
 box.append(el('strong','Rủi ro · '+category+(r.score===null?'':' · '+r.score+'/100')));
 if(!r.scanned)box.append(el('p','Tin cũ thiếu nội dung để quét. Chỉ đối chiếu được thông tin đã lưu.'));
 for(const reason of r.reasons)box.append(el('div','+'+reason.points+' · '+reason.text));
 if(r.baseline)box.append(el('small','Trung vị '+r.baseline.median.toLocaleString('vi-VN')+' đ/giờ · '+r.baseline.count+' mã lớp tương tự.'));
 if(r.requiresReview)box.append(el('p','Xác minh trung tâm qua kênh độc lập. Không chia sẻ OTP. Tránh đặt cọc khi chưa rõ điều kiện.'));
 return box;
}
