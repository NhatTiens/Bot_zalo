import { decisionCard,riskCard } from './analysis.js';
const kinds = { CENTER: 'Trung tâm', GROUP: 'Nhóm', SENDER: 'Người đăng' };
const policies = { NORMAL: 'Bình thường', PREFER: 'Ưu tiên', BLOCK: 'Chặn' };
const styles = { FULL: 'Đầy đủ', SHORT: 'Ngắn gọn', ASK: 'Hỏi lại điều kiện' };
const stateNames = {
  WAITING: 'Đang chờ',
  EXPIRED: 'Đã hết hạn giữ lịch',
  CANCELLED: 'Đã hủy',
  ASSIGNED: 'Đã nhận lớp',
  FEE_PAID: 'Đã trả phí',
};
const localTime = (s) => new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
function controls(ctx) {
  const { el, button, api, notice } = ctx;
  const input = (name, value = '', max = 60) => {
    const n = el('input');
    n.value = value;
    n.maxLength = max;
    n.setAttribute('aria-label', name);
    return n;
  };
  const select = (name, options, value) => {
    const n = el('select');
    n.setAttribute('aria-label', name);
    for (const [k, v] of Object.entries(options)) {
      const o = el('option', v);
      o.value = k;
      n.append(o);
    }
    n.value = value;
    return n;
  };
  const label = (name, n) => {
    const l = el('label', name);
    l.append(n);
    return l;
  };
  const line = (...items) => {
    const d = el('div', undefined, 'tx-tools z17-actions');
    d.append(...items);
    return d;
  };
  const grid = (...items) => {
    const d = el('div', undefined, 'z17-grid');
    d.append(...items);
    return d;
  };
  const post = (path, body) => api('POST', path, { body });
  const copy = (n) =>
    button('Sao chép', async () => {
      try {
        await navigator.clipboard.writeText(n.value);
        notice('Đã sao chép. Kiểm tra đúng người nhận rồi tự gửi trong Zalo.');
      } catch {
        n.focus();
        n.select();
        notice('Chọn phần văn bản và sao chép thủ công.');
      }
    });
  return { input, select, label, line, grid, post, copy };
}
function entryForm(ctx, book, entry, link) {
  const { el, button, render, notice, message } = ctx,
    { select, input, label, grid, line, post } = controls(ctx);
  const name = input('Tên hiển thị', entry?.name);
  const aliases = input('Tên khác', entry?.aliases.join(', '), 310);
  const note = input('Ghi chú', entry?.note, 160);
  const stars = select(
    'Đánh giá',
    { 0: 'Chưa chấm', 1: '1 sao', 2: '2 sao', 3: '3 sao', 4: '4 sao', 5: '5 sao' },
    String(entry?.stars ?? 0)
  );
  const policy = select('Xử lý tin mới', policies, entry?.policy ?? 'NORMAL');
  const kind = link ? select('Loại nguồn', { GROUP: kinds.GROUP, SENDER: kinds.SENDER }, 'GROUP') : null;
  const root = el('div', undefined, 'z17-form'),
    center = !link && (!entry || entry.kind === 'CENTER');
  name.placeholder = center ? 'Ví dụ Sao Mai' : 'Đặt tên riêng để dễ nhớ';
  aliases.placeholder = 'Tối đa 5 tên, cách nhau bằng dấu phẩy';
  note.placeholder = 'Trải nghiệm làm việc, không ghi thông tin liên hệ';
  const buttons = line(
    button(
      entry ? 'Lưu thay đổi' : center ? 'Thêm trung tâm' : 'Lưu nguồn tin',
      async () => {
        if (!name.value.trim()) throw Error('Nhập tên hiển thị.');
        const data = {
          action: 'save',
          version: book.version,
          kind: kind?.value ?? entry?.kind ?? 'CENTER',
          name: name.value.trim(),
          stars: Number(stars.value),
          policy: policy.value,
          note: note.value.trim(),
          aliases: center
            ? aliases.value
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean)
            : [],
        };
        if (link) data.decisionId = link;
        if (entry) data.id = entry.id;
        if (
          data.policy === 'BLOCK' &&
          !confirm('Chặn lớp mới từ nguồn này? Lịch sử và hồ sơ đã tạo vẫn giữ nguyên.')
        )
          return;
        try {
          await post('tutor-bot/sources', data);
        } catch (e) {
          if (e.status === 409)
            throw Error('Nguồn đã có trong danh sách hoặc dữ liệu vừa thay đổi. Tải lại trước khi sửa.');
          if (e.status === 400)
            throw Error('Kiểm tra tên, tên khác và ghi chú. Không nhập liên hệ, URL hoặc tên trùng.');
          throw e;
        }
        await render();
        notice('Đã lưu nguồn. Quy tắc có hiệu lực với lần phân tích kế tiếp.');
      },
      true
    )
  );
  if (entry)
    buttons.append(
      button('Xóa nguồn', async () => {
        if (!confirm('Xóa quy tắc và đánh giá của nguồn này? Lịch sử lớp được giữ nguyên.')) return;
        await post('tutor-bot/sources', {
          action: 'delete',
          version: book.version,
          id: entry.id,
          confirm: true,
        });
        await render();
      })
    );
  root.append(
    grid(
      ...(kind ? [label('Loại nguồn', kind)] : []),
      label('Tên hiển thị', name),
      ...(center ? [label('Tên khác', aliases)] : []),
      label('Đánh giá', stars),
      label('Xử lý tin mới', policy)
    ),
    label('Ghi chú', note),
    buttons
  );
  if (link)
    root.append(
      message('Liên kết với nhóm hoặc người đăng đã ghi nhận ở lớp này. Chỉ dùng tên riêng để nhận biết.')
    );
  return root;
}
export async function sourcesView(ctx) {
  const { el, button, api, block, message, metrics } = ctx,
    { input, grid, label, select } = controls(ctx);
  const book = await api('GET', 'tutor-bot/sources');
  const search = input('Tìm nguồn');
  search.type = 'search';
  search.placeholder = 'Tên trung tâm, nhóm, tên khác…';
  const filter = select('Lọc theo quy tắc', { '': 'Mọi quy tắc', ...policies }, '');
  const by = select(
    'Sắp xếp',
    { RECENT: 'Vừa cập nhật', STARS: 'Nhiều sao', MATCH: 'Nhiều lớp phù hợp' },
    'RECENT'
  );
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
  const list = el('div', undefined, 'z17-list');
  function show() {
    list.replaceChildren();
    const rows = book.entries.filter(
      (x) =>
        (!filter.value || filter.value === x.policy) &&
        fold([x.name, ...x.aliases].join(' ')).includes(fold(search.value.trim()))
    );
    if (by.value === 'STARS') rows.sort((a, b) => b.stars - a.stars);
    if (by.value === 'MATCH') rows.sort((a, b) => b.stats.matched - a.stats.matched);
    if (!rows.length)
      list.append(
        message('Chưa có nguồn phù hợp. Thêm trung tâm ở trên hoặc mở Lịch sử Bot để lưu nhóm và người đăng.')
      );
    for (const x of rows) {
      const card = el('article', undefined, 'z17-box'),
        s = x.stats;
      const title = el('div', undefined, 'z17-head');
      title.append(el('strong', x.name), el('span', policies[x.policy], 'z17-tag ' + x.policy));
      card.append(
        title,
        message(
          kinds[x.kind] +
            ' · ' +
            (x.stars ? '★'.repeat(x.stars) + ' ' + x.stars + '/5' : 'Chưa chấm') +
            (x.aliases.length ? ' · ' + x.aliases.join(', ') : '')
        )
      );
      if (x.note) card.append(el('p', x.note));
      const pct = s.total ? Math.round((100 * s.matched) / s.total) + '%' : '—';
      card.append(
        el('b', s.matched + ' / ' + s.total + ' phù hợp · ' + pct),
        message(s.review + ' cần xem lại · ' + s.rejected + ' bị loại')
      );
      const edit = el('details');
      edit.append(el('summary', 'Sửa nguồn'), entryForm(ctx, book, x));
      card.append(edit);
      list.append(card);
    }
  }
  search.oninput = filter.onchange = by.onchange = show;
  show();
  return [
    block(
      'Sổ nguồn tin',
      metrics({
        'Đã lưu': book.entries.length,
        'Ưu tiên': book.entries.filter((x) => x.policy === 'PREFER').length,
        'Đã chặn': book.entries.filter((x) => x.policy === 'BLOCK').length,
      }),
      message(
        'Số sao do bạn tự đánh giá. Chặn có hiệu lực trước ưu tiên. Ưu tiên không bỏ qua học phí, hồ sơ hoặc lịch bận.'
      )
    ),
    block(
      'Thêm trung tâm',
      message(
        'Dùng tên trên dòng riêng như “Trung tâm: Sao Mai” hoặc “TTGS: Sao Mai”. So khớp trọn tên, bỏ dấu và không phân biệt hoa thường.'
      ),
      entryForm(ctx, book)
    ),
    block(
      'Danh sách nguồn',
      grid(label('Tìm nguồn', search), label('Lọc theo quy tắc', filter), label('Sắp xếp', by)),
      message(
        'Thống kê theo tối đa 5.000 quyết định gần nhất. Một lớp có thể liên quan tới nhiều nguồn. Tỷ lệ phù hợp phản ánh bộ lọc cá nhân.'
      ),
      list
    ),
  ];
}
export function historyActions(ctx, x) {
  const { el, button, message } = ctx,
    { line } = controls(ctx);
  const result = el('div', undefined, 'z17-actions');
  if (x.details?.capture)
    result.append(
      message(x.details.capture === 'OCR_GROUP' ? 'Ảnh nhóm · đã duyệt' : 'Ảnh nhập tay · đã duyệt')
    );
  if (x.sources?.length)
    result.append(
      message(
        x.sources
          .map((s) => s.name + ' · ' + policies[s.policy] + (s.stars ? ' · ' + s.stars + '★' : ''))
          .join(' / ')
      )
    );
  const box = el('div'),
    actions = line();
  if (
    x.status === 'MATCHED' &&
    x.details?.code &&
    x.details?.decision?.pay &&
    ['SESSION', 'HOUR'].includes(x.details.decision.pay.unit)
  ) {
    actions.append(button('Đăng ký nhanh', () => quick(ctx, x.id, box), true));
  }
  if (x.sourceVersion && x.details?.sourceGroup && x.details.capture !== 'OCR_FILE')
    actions.append(
      button('Lưu nguồn tin', () =>
        box.replaceChildren(entryForm(ctx, { version: x.sourceVersion }, null, x.id))
      )
    );
  result.append(actions, box);
  return result;
}
export function quick(ctx, id, box) {
  const { el, button, message, notice } = ctx,
    { line, select, label, grid, post, copy } = controls(ctx);
  const style = select('Mẫu phản hồi', styles, 'FULL'),
    ttl = select('Giữ lịch', { 15: '15 phút', 30: '30 phút', 60: '60 phút', 120: '120 phút' }, '30');
  const out = el('div', undefined, 'z17-form');
  const update = async () => {
    const req = { id, style: style.value, ttl: Number(ttl.value) };
    const load = async (body) => {
      try {
        return await post('tutor-bot/quick', body);
      } catch (e) {
        if ([400, 409, 422].includes(e.status))
          throw Error(
            'Chưa thể giữ lịch. Kiểm tra lớp trùng, mức phí, lịch, nguồn bị chặn hoặc bộ lọc và cảnh báo vừa thay đổi. Bấm Kiểm tra lại.'
          );
        throw e;
      }
    };
    out.replaceChildren(message('Đang đối chiếu lịch 28 ngày…'));
    let r;
    try {
      r = await load({ ...req, action: 'preview' });
    } catch (e) {
      out.replaceChildren(message(e.message));
      return;
    }
    const done = (x) =>
      out.replaceChildren(
        el('strong', stateNames[x.status] ?? x.status),
        message(
          'Hạn giữ lịch · ' + localTime(x.until) + ' · Xem Hồ sơ nhận lớp để quản lý. Không gửi tin tự động.'
        )
      );
    if (r.existing) return done(r);
    const draft = el('textarea');
    draft.value = r.draft;
    draft.rows = 4;
    const tools = line(copy(draft));
    const review=el('input'),labelRisk=el('label',undefined,'m22-check');
    review.type='checkbox';
    labelRisk.append(review,el('span','Tôi đã đọc cảnh báo và xác minh điều kiện nhận lớp.'));
    const checkRisk=()=>{if(r.risk?.requiresReview&&!review.checked)throw Error('Hãy xác minh nguồn và đánh dấu đã đọc cảnh báo trước khi giữ lịch.')};
    if (req.style !== 'ASK')
      tools.append(
        button(
          'Đã gửi trên Zalo · giữ lịch',
          async () => {
            checkRisk();
            if (
              !confirm(
                'Bạn đã tự gửi cho đúng người đăng và xác nhận các điều kiện của ' +
                  r.offer +
                  '? Giữ lịch ' +
                  req.ttl +
                  ' phút trên máy này?'
              )
            )
              return;
            done(
              await load({
                ...req,
                action: 'commit',
                stamp: r.stamp,
                ...(r.risk?.requiresReview?{reviewedRisk:review.checked}:{}),
                submittedManually: true,
                confirmTerms: true,
              })
            );
            notice('Đã ghi nhận hồ sơ và giữ lịch tạm thời.');
          },
          true
        )
      );
    out.replaceChildren(
      el('strong', r.offer + ' · ' + r.money + ' · phí ' + r.fee + '%'),
      message(r.hours),
      ...(r.risk?[riskCard(el,r.risk)]:[]),
      ...(r.risk?.requiresReview&&req.style!=='ASK'?[labelRisk]:[]),
      label('Nội dung phản hồi', draft),
      message(
        'Bạn có thể sửa lời nhắn. Việc giữ lịch dùng đúng điều kiện hiển thị. Tự dán và gửi trong Zalo.'
      ),
      tools
    );
  };
  style.onchange = ttl.onchange = () =>
    out.replaceChildren(message('Bấm Kiểm tra lại để tạo bản xem trước mới.'));
  box.replaceChildren(
    grid(label('Mẫu phản hồi', style), label('Giữ lịch', ttl)),
    line(
      button('Kiểm tra lại', update),
      button('Đóng', () => box.replaceChildren())
    ),
    out
  );
  return update();
}
export function appStatus(ctx, x) {
  const { el, button, message, api, render } = ctx;
  const box = el('div', undefined, 'z17-box'),
    s = x.source,
    t = x.terms;
  const title = [s?.code, s?.subject, stateNames[x.status] || x.status].filter(Boolean).join(' · ');
  box.append(el('strong', title), message('Hạn giữ lịch · ' + localTime(x.hold.expiresAt)));
  if (t)
    box.append(
      message(
        t.priceVnd.toLocaleString('vi-VN') +
          ' đ/' +
          (t.unit === 'SESSION' ? 'buổi' : 'giờ') +
          ' · phí ' +
          t.feePercent +
          '%'
      )
    );
  if (['WAITING', 'EXPIRED'].includes(x.status))
    box.append(
      button('Hủy hồ sơ và nhả lịch', async () => {
        if (!confirm('Chỉ hủy hồ sơ và nhả lịch trên máy? Nếu cần, hãy tự báo cho người đăng.')) return;
        await api('POST', 'tutor-applications/' + x.id + '/cancel', {
          version: x.version,
          body: { confirmCancel: true },
        });
        await render();
      })
    );
  return box;
}
export async function ocrView(ctx) {
  const { api, el, block, message, button, notice, render, run } = ctx,
    { post, label, input, grid, line } = controls(ctx);
  const state = await api('GET', 'local-ocr'),
    cfg = (await api('GET', 'tutor-bot/config')).settings;
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg';
  const group = input('ID nhóm', cfg.groups[0] ?? '', 100),
    sender = input('ID người đăng', cfg.senders[0] ?? 'manual-ocr', 100);
  const area = el('textarea');
  area.rows = 9;
  area.maxLength = 12000;
  area.spellcheck = false;
  const source = el('div'),
    result = el('div'),
    work = el('div'),
    summary = el('div'),
    info = el('div'),
    queue = el('div', undefined, 'z17-list');
  const canvas = el('canvas');
  canvas.className = 'z17-preview';
  canvas.hidden = true;
  const review = block(
    'Đối chiếu văn bản',
    summary,
    canvas,
    source,
    label('Văn bản nhận dạng', area),
    work,
    result
  );
  review.hidden = true;
  let current = null,
    proof = null,
    expiry;
  const read = async (body) => {
    try {
      return await post('local-ocr', body);
    } catch (e) {
      if (e.status === 409)
        throw Error('Ảnh đã hết hạn, nhóm đã đổi hoặc Worker đang dừng. Tải lại hàng chờ.');
      if (e.status === 422) throw Error('Chưa đọc được chữ. Thử ảnh rõ hơn hoặc cắt riêng vùng tin lớp.');
      if (e.status === 429) throw Error('Máy đang đọc một ảnh khác. Chờ xử lý xong rồi thử lại.');
      if (e.status === 503 || e.status === 504)
        throw Error('OCR chưa sẵn sàng. Kiểm tra gói ngôn ngữ và thử ảnh nhỏ hơn.');
      throw e;
    }
  };
  function clear() {
    clearTimeout(expiry);
    current = null;
    review.hidden = true;
    area.value = '';
    result.replaceChildren();
    canvas.hidden = true;
    canvas.width = 1;
    proof = null;
  }
  function reset() {
    proof = null;
    result.replaceChildren();
  }
  area.oninput = group.oninput = sender.oninput = reset;
  function open(row, r) {
    current = row;
    reset();
    review.hidden = false;
    area.value = r.text;
    if (row) expiry = setTimeout(clear, Math.max(1, row.expires - Date.now()));
    group.value = r.group || cfg.groups[0] || '';
    sender.value = r.sender || cfg.senders[0] || 'manual-ocr';
    source.replaceChildren(
      ...(row
        ? [message('Ảnh từ nhóm đã chọn. Kiểm tra tin gốc trong Zalo trước khi duyệt.')]
        : [grid(label('ID nhóm', group), label('ID người đăng', sender))])
    );
    summary.replaceChildren(
      el('strong', 'Độ tin cậy OCR · ' + r.confidence + '/100'),
      message(
        (r.confidence < 80 ? 'Ảnh khó đọc. ' : '') +
          'Kiểm tra mã lớp, số tiền, phần trăm và giờ. Điểm OCR không bảo đảm từng chữ số đúng.'
      )
    );
    review.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  const preview = button('Phân tích chữ đã kiểm tra', async () => {
    reset();
    const data = { message: area.value.trim(), group: group.value.trim(), sender: sender.value.trim() };
    if (!data.group || !data.sender)
      throw Error('Chọn nhóm trong Kết nối nguồn tin trước hoặc nhập ID cho mô phỏng.');
    const selectedRow = current;
    const r = await post('tutor-bot/simulate', data);
    if (current !== selectedRow || !review.isConnected || review.hidden) return;
    if (!r.items.length) throw Error('Chưa thấy lớp. Kiểm tra văn bản và mã lớp.');
    result.append(el('h3', r.totalPosts + ' tin lớp · ' + r.items.length + ' kết quả'));
    for (const x of r.items) result.append(decisionCard(x, ctx));
    proof = data;
    result.append(
      button(
        current ? 'Duyệt và đưa vào bộ lọc' : 'Xác nhận lưu vào lịch sử',
        async () => {
          if (
            !proof ||
            !confirm(
              'Đã kiểm tra mã lớp, điều kiện, lịch và học phí với ảnh gốc? ' +
                (current ? 'Lớp phù hợp có thể tạo thông báo.' : 'Ảnh nhập tay chỉ ghi lịch sử.')
            )
          )
            return;
          if (current) {
            const r = await read({
              action: 'approve',
              id: current.id,
              confirm: true,
              message: proof.message,
            });
            notice(
              r.state === 'DUPLICATE'
                ? 'Ảnh trùng, không tạo thêm lớp.'
                : 'Đã duyệt ảnh nhóm · ' + r.matched + ' phù hợp.'
            );
            clear();
            await refresh();
          } else {
            const r = await post('tutor-bot/checked', { ...proof, confirm: true });
            clear();
            notice('Đã ghi ' + r.items.filter((x) => !x.duplicate).length + ' kết quả mới vào Lịch sử Bot.');
          }
        },
        true
      )
    );
  });
  work.append(line(preview, button('Xóa khỏi màn hình', clear)));
  const upload = button(
    'Đọc ảnh trên máy',
    async () => {
      const f = file.files?.[0];
      if (!f || !['image/png', 'image/jpeg'].includes(f.type) || f.size > 4194304)
        throw Error('Chọn một ảnh PNG hoặc JPEG tối đa 4 MB.');
      clear();
      info.replaceChildren(message('Đang nhận dạng tiếng Việt trên máy…'));
      try {
        const image = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(',')[1]);
          r.onerror = () => reject(Error('Không đọc được tệp'));
          r.readAsDataURL(f);
        });
        const r = await read({ action: 'file', image });
        const bitmap = await createImageBitmap(f);
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        bitmap.close();
        canvas.hidden = false;
        open(null, r);
      } finally {
        info.replaceChildren();
        file.value = '';
      }
    },
    true
  );
  const panel = block(
    'Đọc ảnh đã lưu',
    message(
      'Ảnh PNG hoặc JPEG, tối đa 4 MB và 8 triệu điểm ảnh. Xử lý ngay trên máy. Chọn ảnh nội dung lớp đã được phép sử dụng.'
    ),
    line(file, upload),
    info
  );
  const stream = block(
    'Ảnh nhóm chờ duyệt',
    message(
      'Chỉ ảnh mới trong nhóm đang theo dõi. Giữ tối đa 8 bản chữ trong 10 phút. Bật lại khi đổi nhóm hoặc kết nối lại. Không duyệt thì không gửi thông báo.'
    ),
    queue
  );
  async function refresh(r) {
    const status = r ?? (await api('GET', 'local-ocr'));
    queue.replaceChildren();
    const tools = line(button('Tải lại hàng chờ', () => refresh()));
    if (status.enabled) {
      tools.append(
        button('Tắt đọc ảnh nhóm', async () => {
          await read({ action: 'off' });
          clear();
          await refresh();
        })
      );
      if (status.demo)
        tools.append(
          button(
            'Thử ảnh mẫu',
            async () => {
              await read({ action: 'demo' });
              await refresh();
            },
            true
          )
        );
    } else if (status.watching && status.ready)
      tools.append(
        button(
          'Bật đọc ảnh nhóm',
          async () => {
            if (
              !confirm(
                'Cho phép tải và đọc ảnh mới từ các nhóm đã chọn trong phiên này? Chỉ bật với nhóm cho phép xử lý ảnh.'
              )
            )
              return;
            await read({ action: 'on', confirm: true, epoch: status.epoch });
            await refresh();
          },
          true
        )
      );
    queue.append(
      el(
        'strong',
        status.enabled
          ? 'Đang đọc ảnh nhóm · ' + status.items.length + '/8'
          : status.watching
            ? 'Chưa bật đọc ảnh nhóm'
            : 'Mở Kết nối nguồn tin và bắt đầu theo dõi nhóm trước.'
      ),
      tools
    );
    if (status.busy) queue.append(message('Đang xử lý ảnh. Bấm tải lại sau vài giây.'));
    if (status.dropped)
      queue.append(message('Đã bỏ qua ' + status.dropped + ' ảnh do bận, không đọc được hoặc hàng chờ đầy.'));
    for (const row of status.items) {
      const box = el('div', undefined, 'z17-box');
      box.append(
        el('strong', 'Ảnh · ' + row.code),
        message('Hết hạn lúc ' + localTime(row.expires)),
        line(
          button(
            'Mở văn bản',
            async () => {
              clear();
              open(row, await read({ action: 'open', id: row.id }));
            },
            true
          ),
          button('Bỏ ảnh', async () => {
            await read({ action: 'discard', id: row.id });
            if (row.id === current?.id) clear();
            await refresh();
          })
        )
      );
      queue.append(box);
    }
    if (current && !status.items.some((x) => x.id === current.id)) clear();
  }
  await refresh(state);
  // Only update the list of pending IDs. Opening a transcript always requires a user action.
  let last = JSON.stringify([state.items, state.busy, state.enabled, state.dropped]);
  const timer = setInterval(async () => {
    if (!stream.isConnected) {
      clearInterval(timer);
      return;
    }
    if (document.hidden || queue.querySelector('button:disabled')) return;
    try {
      const s = await api('GET', 'local-ocr');
      const next = JSON.stringify([s.items, s.busy, s.enabled, s.dropped]);
      if (stream.isConnected && next !== last) {
        last = next;
        await refresh(s);
      }
    } catch {
      clearInterval(timer);
      clear();
    }
  }, 15000);
  return [panel, stream, review];
}
