// Deterministic, fictitious examples shared by the simulator, Demo bridge and rehearsal.
export const minimums = () => ({ minSession: 0, minHourly: 0, minMonth: 0, minNet: 0 });
export function advancedDefaults() {
  return {
    enabled: false,
    ranking: 'NET',
    costKm: 0,
    rest: 0,
    zones: [],
    places: [],
    routes: [],
    sources: [],
    profiles: [],
  };
}
export function newProfile(name, base) {
  return {
    name,
    enabled: true,
    subjects: base.subjects?.length ? [...base.subjects] : ['Toan'],
    grades: [...(base.grades ?? [])],
    modes: base.modes?.length ? [...base.modes] : ['ONLINE'],
    areas: [],
    maxKm: 0,
    maxFee: base.maxFee ?? 30,
    ...minimums(),
    minSession: base.minSession ?? 0,
    minHourly: base.minHourly ?? 0,
    minMonth: base.minMonth ?? 0,
    rates: [],
  };
}
export function exampleSettings() {
  const online = newProfile('Toán trực tuyến', { subjects: ['Toan'], grades: [11], minSession: 250000 });
  online.rates = [{ subject: 'Toan', grade: 11, mode: 'ONLINE', ...minimums(), minSession: 330000 }];
  const offline = newProfile('Dạy gần nhà', {
    subjects: ['Toan'],
    grades: [11],
    modes: ['OFFLINE'],
    minSession: 320000,
  });
  offline.minNet = 300000;
  offline.maxKm = 6;
  return {
    ...advancedDefaults(),
    enabled: true,
    costKm: 2000,
    rest: 10,
    profiles: [online, offline],
    zones: [
      { name: 'Quận 10', km: 4, minutes: 20 },
      { name: 'Quận 1', km: 9, minutes: 35 },
    ],
    routes: [{ from: 'Quận 10', to: 'Quận 1', minutes: 25 }],
    sources: [
      { kind: 'CENTER', value: 'Sao Mai', policy: 'PREFER' },
      { kind: 'CENTER', value: 'Mẫu Chặn', policy: 'BLOCK' },
    ],
  };
}
const offer = (code, mode, pay, fee) =>
  [
    code + '. Toán 11',
    mode,
    'Yêu cầu: SV nam 2 năm kinh nghiệm',
    'Lịch: T2,T4 19h30-21h',
    'HP: ' + pay + 'k/b',
    fee,
  ]
    .filter(Boolean)
    .join('\n');
export const sample1510 = [
  'Trung tâm: Sao Mai',
  offer('GS15101', 'Trực tiếp\nĐC: Quận 10', 400, 'Phí 20%'),
  offer('GS15102', 'Online', 360, 'Miễn phí'),
  offer('GS15103', 'Trực tiếp\nĐC: Quận 1', 450, 'Phí 0%'),
  offer('GS15104', 'Online', 300, 'Phí 0%'),
  offer('GS15105', 'Online', 400, ''),
].join('\n\n');
