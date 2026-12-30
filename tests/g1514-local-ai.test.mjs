import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { botDefaults, parseMessage } from '../apps/api/src/bot/rules.ts';
import { matchMessage } from '../apps/api/src/bot/matching.ts';
import { fold } from '../apps/api/src/bot/vietnamese.ts';
import { intent, understand } from '../apps/api/src/bot/language.ts';
import {
  emptyMemory,
  readMemory,
  stats,
  updateMemory,
  features,
  buildModel,
  MAX_EXAMPLES,
} from '../apps/api/src/bot/learning.ts';
import { personalCommand } from '../apps/api/src/integration/personal.ts';
import { createBridge } from '../apps/zalo-personal/bridge.mjs';
import { sample1514, batch159 } from '../apps/customer-web/public/examples.js';
const cfg = {
  ...botDefaults(),
  enabled: true,
  subjects: ['Toan'],
  grades: [11],
  roles: ['SV'],
  gender: 'NAM',
  experienceYears: 2,
  groups: ['g'],
  minSession: 250000,
};
const empty = { events: [], missingDates: [], gap: 30, includeMakeups: false };
const check = (message = sample1514, calendar = empty, patch = {}) =>
  matchMessage(
    { ...cfg, ...patch },
    { group: 'g', sender: 's', message },
    calendar,
    '2026-12-26',
    new Date('2026-12-25T04:00Z')
  );
const sample = sample1514.split('\n'),
  base = sample[2];
const single = (s = base, cal, patch) => check(s, cal, patch).results[0];
const results = check().results;
const row = (i) => results.find((x) => x.listing.code === 'AI140' + i);
const testAI = (name, fn) => test('G15.14 ' + name, fn);
testAI('Vietnamese intent on twelve synthetic paraphrases, abstains on sparse text', () => {
  const examples = {
    OFFER: [
      'Cần tìm gia sư môn Toán lớp mười',
      'PHỤ HUYNH cần thầy cô dạy con',
      'Tìm gia sư dạy kèm Lý tại nhà',
      'Tuyển SV dạy Toán online',
    ],
    CHAT: [
      'Cho em hỏi lớp này đã có giáo viên chưa',
      'Còn ai biết không ạ',
      'Xin review trung tâm này ạ',
      'Đã gửi tin nhắn rồi anh ơi',
    ],
    SEEKER: [
      'Em muốn tìm lớp dạy Hóa',
      'Cho em xin lớp Toán 11',
      'Mình nhận dạy kèm Vật Lý',
      'Em muốn nhận thêm lớp dạy online',
    ],
  };
  for (const [label, lines] of Object.entries(examples))
    for (const s of lines) assert.equal(intent(fold(s)), label, s);
  assert.equal(intent('toan 11'), 'UNKNOWN');
});
testAI('seeking work or asking questions cannot become instant matches even with complete terms', () => {
  for (const pre of ['Cho em xin lớp', 'Em nhận dạy kèm', 'Cho mình hỏi']) {
    const x = single(base.replace('Toán', pre + ' Toán'));
    assert.ok(x.decision.review.includes('CHECK_INTENT'));
    assert.notEqual(x.decision.status, 'MATCHED');
    assert.equal(features(x), null);
  }
});
testAI('six offers stay isolated with independent rates, conditions, grades and explanations', () => {
  assert.equal(check().totalPosts, 6);
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((i) => row(i).decision.status),
    ['MATCHED', 'MATCHED', 'MATCHED', 'REVIEW', 'REVIEW', 'REJECTED']
  );
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((i) => row(i).decision.perSession),
    [360000, 400000, 380000, 350000, 360000, 100000]
  );
  assert.equal(row(1).analysis.insight.category, 'OFFER');
  assert.equal(row(1).analysis.insight.expanded, true);
  assert.deepEqual(row(2).analysis.insight.conditions, []);
  assert.equal(row(4).analysis.insight.fixedFee, 200000);
  assert.equal(row(4).analysis.fee, null);
  assert.deepEqual(row(4).analysis.insight.conditions, ['TRIAL']);
  assert.ok(row(6).decision.rejected.includes('PAY_LIMIT'));
  assert.ok(row(1).analysis.score > row(4).analysis.score);
});
testAI('explicit codes embedded in a single line start new offers', () => {
  const text = [sample[0], sample[1], sample[5]].map((x) => x.replace('📚 ', '')).join(' ');
  const { results: r, totalPosts } = check(text);
  assert.equal(totalPosts, 3);
  assert.deepEqual(r.map((x) => x.listing.code).sort(), ['AI1401', 'AI1402', 'AI1406']);
});
testAI('narrow spelling repair only in grade context, never silently confirms', () => {
  for (const typo of ['Toam', 'T0an', 'Taon', 'Toaan']) {
    const x = single(base.replace('Toán 11', typo + '11'));
    assert.equal(x.subject, 'Toan');
    assert.equal(x.decision.status, 'REVIEW');
    assert.ok(x.decision.review.includes('SPELLING_REVIEW'));
    assert.equal(features(x), null);
  }
  assert.equal(understand(['toam bakery', 'dia chi: toam 11']).spell, false);
  assert.equal(understand(['tieng ahn lop 9']).spell, true);
});
testAI('experience, academic year and gender are not interchangeable', () => {
  assert.equal(single(batch159).decision.status, 'MATCHED');
  for (const s of ['SV năm 3', 'SV nữ năm 3', 'SV nam năm 3', 'GV đứng lớp', 'SV sư phạm']) {
    const x = single(base.replace('SV nam', s));
    assert.ok(x.decision.review.includes('REVIEW_REQUIREMENT'), s);
  }
});
testAI('flags certificates, support and risk cues, no automatic approval of a deposit', () => {
  const x = single(
    base + ' | Yêu cầu IELTS 7.0, dạy song ngữ, học thử, đặt cọc, bật camera, 2 HS mất gốc, luyện thi'
  );
  for (const k of ['CERTIFICATE', 'LANGUAGE', 'TRIAL', 'DEPOSIT', 'EQUIPMENT', 'GROUP', 'SUPPORT', 'EXAM'])
    assert.ok(x.analysis.insight.conditions.includes(k), k);
  assert.notEqual(x.decision.status, 'MATCHED');
});
testAI('ambiguous fee including different later rates never gets a confirmed percentage', () => {
  for (const fee of [
    'Phí nhận lớp 0% tháng đầu 10% tháng sau',
    'Phí 0% | 25% sau khi dạy',
    'Phí GT 0% tháng đầu',
    'Phí 0% hoặc 30%',
    'Phí 200k',
    'Phí NL 1tr',
    'Không miễn phí',
  ]) {
    const x = single(base.replace('miễn phí', fee));
    assert.ok(x.decision.review.includes('AMBIGUOUS_FEE'), fee);
    assert.equal(x.decision.status, 'REVIEW');
    assert.equal(features(x), null);
    assert.equal(x.decision.perSession, 380000);
  }
});
testAI('price alternatives and negotiation do not generate certain matches', () => {
  for (const fee of ['300-500k/b', 'từ 350k/b', '380k/b có thể tăng', '400k/b thương lượng'])
    assert.notEqual(single(base.replace('380k/b', fee)).decision.status, 'MATCHED', fee);
});
testAI('duration slang converts to minutes independent of pay', () => {
  for (const phrase of ['1 tiếng rưỡi', '1h30p/b', '90ph/b', '90’/b']) {
    const x = single(base.replace('19h30-21h', '19h30, ' + phrase));
    assert.equal(x.listing.duration, 90, phrase);
    assert.equal(x.decision.perSession, 380000);
  }
});
testAI('flexible proposal chooses 2 of 5 days and obeys an event in week four', () => {
  const x = row(5);
  assert.equal(x.listing.duration, 90);
  assert.deepEqual(x.listing.days, [1, 2, 3, 4, 5]);
  assert.equal(x.decision.schedule.length, 2);
  assert.ok(x.decision.review.includes('PROPOSED_SCHEDULE'));
  const busy = {
    ...empty,
    events: [{ id: 'busy', kind: 'BUSY', date: '2027-01-18', start: 990, end: 1310 }],
  };
  const y = single(sample[4], busy);
  assert.equal(y.decision.schedule.length, 2);
  assert.ok(!y.decision.schedule.some((e) => e.weekday === 1));
  for (const e of y.decision.schedule) assert.ok(e.start >= 1080 && e.end <= 1260 && e.end - e.start === 90);
  assert.equal(y.decision.status, 'REVIEW');
});
testAI('availability never supplies a made-up duration or impossible start', () => {
  for (const s of [
    sample[4].replace(', 90p/b', ''),
    sample[4].replace('21h', '19h'),
    sample[4].replace('18h', '26h'),
    sample[4].replace('18h', '18h60'),
  ]) {
    const x = single(s);
    assert.notEqual(x.decision.status, 'MATCHED');
    assert.equal(x.listing.options.length, 0);
  }
});
testAI('source restrictions, stop, closed class and refused role still take precedence', () => {
  for (const x of [
    single(base, empty, { enabled: false }),
    single(base, empty, { groups: ['other'] }),
    single(base + ' | Đã khóa lớp'),
    single(base.replace('SV nam', 'không nhận SV')),
  ]) {
    assert.notEqual(x.decision.status, 'MATCHED');
    assert.equal(features(x), null);
  }
});
testAI('the summary, learning features and mobile cues have no contact, source or input text', () => {
  const x = single(base + '\nLH: 0912345678 SECRETNAME');
  assert.doesNotMatch(
    JSON.stringify([
      x.analysis,
      features({ ...x, sourceGroup: 'private-group', sourceSender: 'private-id' }),
    ]),
    /0912345678|SECRETNAME|private-group|private-id|miễn phí/
  );
  assert.deepEqual(Object.keys(features(x)).sort(), [
    'days',
    'duration',
    'fee',
    'grade',
    'hour',
    'mode',
    'pay',
    'subject',
  ]);
});
testAI('one post and total decision bounds remain in force', () => {
  assert.throws(() => parseMessage('x'.repeat(12001), 'g'));
  assert.throws(() =>
    parseMessage([...Array(13)].map((_, i) => base.replace('AI1403', 'LX' + (101 + i))).join('\n'), 'g')
  );
});
testAI('untrusted IPC cannot inject custom text, select a group or send a message', () => {
  assert.equal(personalCommand({ action: 'batch1514' }).action, 'batch1514');
  for (const data of [{ message: 'fake' }, { groups: ['real'] }, { token: 'x' }, { text: base }])
    assert.throws(() => personalCommand({ action: 'batch1514', ...data }));
  assert.equal(createBridge({ demo: false }).simulate('batch1514'), false);
  assert.equal(createBridge({ demo: true }).simulate('batch1514'), false);
});
const enabled = () => updateMemory(emptyMemory(), { action: 'toggle', version: 1, enabled: true });
const vote = (m, id, choice = 'LIKE') =>
  updateMemory(m, { action: 'feedback', version: m.version, id, choice });
const training = (n = 3, choice = 'LIKE') => {
  const rows = Array.from({ length: n }, (_, i) => ({ id: randomUUID(), details: row(1 + (i % 3)) }));
  return { m: rows.reduce((m, x) => vote(m, x.id, choice), enabled()), rows };
};
testAI('learning off by default, no model or feedback without opt-in', () => {
  const m = readMemory(null);
  assert.equal(m.enabled, false);
  assert.equal(buildModel(m, [])(row(1)), null);
  assert.throws(() => vote(m, randomUUID()), /off/);
  for (const arg of [
    { action: 'toggle', enabled: true },
    { action: 'clear', confirm: true },
  ])
    assert.throws(() => updateMemory(m, { ...arg, version: 1 }, true));
});
testAI('vote validation, stale version, unknown fields and malformed row data fail closed', () => {
  const m = enabled();
  const id = randomUUID();
  for (const arg of [
    { id: 'bad' },
    { choice: 'SEND' },
    { raw: 'private' },
    { version: 1 },
    { features: { pay: 500000 } },
  ])
    assert.throws(() =>
      updateMemory(m, { action: 'feedback', version: m.version, id, choice: 'LIKE', ...arg })
    );
  assert.throws(() =>
    readMemory({
      ...m,
      votes: [
        { id, choice: 'LIKE' },
        { id, choice: 'SKIP' },
      ],
    })
  );
  assert.throws(() => readMemory({ ...m, votes: [{ id, choice: 'LIKE', token: 'x' }] }));
});
testAI('only a single label per decision, reversible and no label text stored', () => {
  const id = randomUUID(),
    m = vote(vote(enabled(), id), id, 'SKIP');
  assert.deepEqual(m.votes, [{ id, choice: 'SKIP' }]);
  assert.equal(stats(m).skipped, 1);
  assert.deepEqual(readMemory(JSON.parse(JSON.stringify(m))), m);
  assert.equal(stats(vote(m, id, 'UNDO')).count, 0);
});
testAI('keeps exactly the 200 most recently evaluated classes', () => {
  const { m, rows } = training(MAX_EXAMPLES + 1);
  assert.equal(m.votes.length, 200);
  assert.equal(m.votes[0].id, rows.at(-1).id);
  assert.ok(!m.votes.some((x) => x.id === rows[0].id));
});
testAI('cold start needs three other usable votes and excludes current decision', () => {
  const { m, rows } = training();
  assert.equal(buildModel(m, rows.slice(0, 2))(row(1)).score, null);
  const predict = buildModel(m, rows);
  const old = predict(row(1), rows[0].id);
  assert.equal(old.count, 2);
  assert.equal(old.choice, 'LIKE');
  assert.equal(old.score, null);
  const fresh = predict(row(1));
  assert.equal(fresh.count, 3);
  assert.ok(fresh.score > 50 && fresh.score < 100);
  assert.equal(fresh.similar.length, 3);
});
testAI('blocked, unrelated and invalid inputs cannot train or receive learned ranking', () => {
  const { m, rows } = training();
  const predict = buildModel(m, rows);
  for (const d of [
    row(6),
    row(4),
    null,
    {},
    { ...row(1), subject: 'private-name' },
    { ...row(1), analysis: { ...row(1).analysis, blocked: true } },
  ]) {
    assert.equal(predict(d), null);
    assert.equal(
      buildModel(
        m,
        rows.map((x) => ({ ...x, details: d }))
      )(row(1)).count,
      0
    );
  }
  const other = {
    ...row(1),
    subject: 'Anh',
    analysis: { ...row(1).analysis, mode: 'OFFLINE', grade: 4, days: [], duration: 30 },
    decision: { ...row(1).decision, perSession: 900000, schedule: [] },
  };
  assert.equal(predict(other).count, 0);
});
testAI('at most nine nearest examples, negative votes reduce affinity without changing any decision', () => {
  const { m, rows } = training(20, 'SKIP'),
    prior = structuredClone(results);
  const low = buildModel(m, rows)(row(1));
  assert.equal(low.count, 9);
  assert.ok(low.score < 50);
  const all = rows.reduce((p, x) => vote(p, x.id), m);
  assert.ok(buildModel(all, rows)(row(1)).score > low.score);
  assert.deepEqual(results, prior);
});
testAI('pause retains labels without predicting and clear requires explicit confirmation', () => {
  const { m, rows } = training();
  const paused = updateMemory(m, { version: m.version, action: 'toggle', enabled: false });
  assert.equal(paused.votes.length, 3);
  assert.equal(buildModel(paused, rows)(row(1)), null);
  assert.throws(() => updateMemory(paused, { version: paused.version, action: 'clear' }));
  const reset = updateMemory(paused, { version: paused.version, action: 'clear', confirm: true });
  assert.equal(reset.enabled, false);
  assert.equal(stats(reset).count, 0);
});
testAI('waived requirements are not demands and later positive clauses still require checking', () => {
  const x = single(base + ' | Không cần đặt cọc, không học thử, không yêu cầu IELTS');
  assert.deepEqual(x.analysis.insight.conditions, []);
  const y = single(base + ' | Không cần đặt cọc, nhưng phải chuyển khoản trước');
  assert.ok(y.analysis.insight.conditions.includes('DEPOSIT'));
  assert.equal(y.decision.status, 'REVIEW');
});
testAI('ties are deterministic in vote order, independent of DB row order and duplicate rows', () => {
  const { m, rows } = training(10);
  for (const r of rows) r.details = row(1);
  const voted = vote(m, rows[0].id, 'SKIP');
  const first = buildModel(voted, rows)(row(1));
  assert.equal(first.liked, 8);
  assert.deepEqual(buildModel(voted, rows.toReversed())(row(1)), first);
  assert.equal(buildModel(voted, Array(5).fill(rows[0]))(row(1)).count, 1);
});
