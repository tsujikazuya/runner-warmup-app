import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Exercises = require('../src/exercises.js');
const Generator = require('../src/generator.js');

const baseInput = {
  fatigue: 3,
  painSites: ['none'],
  painLevel: 0,
  sleepHours: 7.5,
  sleepQuality: 'good',
  restingHr: 48,
  baselineHr: 48,
  menstrualStatus: 'normal',
  anemiaSign: 'none',
  purpose: 'point',
  availableMinutes: 15
};

test('基本のRAMP順（Raise -> Activate -> Mobilise -> Potentiate）と必須項目を満たす', () => {
  const res = Generator.generateProgram(baseInput);
  const phases = res.items.map((i) => i.phase);
  const order = ['priority_mobilise', 'raise', 'activate', 'mobilise', 'potentiate'];

  let prevIdx = -1;
  for (const ph of phases) {
    const idx = order.indexOf(ph);
    assert.ok(idx >= prevIdx, `フェーズ順序が不正: ${phases.join(' -> ')}`);
    prevIdx = idx;
  }

  for (const requiredPhase of ['raise', 'activate', 'mobilise', 'potentiate']) {
    assert.ok(phases.includes(requiredPhase), `${requiredPhase} が含まれること`);
  }

  for (const item of res.items) {
    assert.ok(item.name && item.name.length > 0, '種目名があること');
    assert.ok(item.prescription && item.prescription.length > 0, '時間または回数があること');
    assert.ok(item.durationSec > 0, 'タイマー秒数が正であること');
    assert.ok(Array.isArray(item.points) && item.points.length >= 2, '実施ポイントがあること');
  }

  assert.ok(res.reasons.length >= 1, '調整理由が必ず表示されること');
  assert.equal(res.needsStaffConsult, false, '良好な体調ではスタッフ相談フラグはfalse');
});

test('痛み部位があるとき、該当部位のモビリティ種目がプログラム先頭に配置される', () => {
  const sites = ['achilles', 'calf', 'knee', 'hip', 'lower_back', 'plantar'];
  for (const site of sites) {
    const res = Generator.generateProgram({
      ...baseInput,
      painSites: [site],
      painLevel: 3
    });
    assert.equal(res.items[0].phase, 'priority_mobilise', `${site}: 先頭がpriority_mobilise`);
    assert.equal(res.items[0].targetSite, site, `${site}: 先頭種目の対象部位が一致`);
    assert.ok(
      res.reasons.some((r) => r.includes('先頭')),
      `${site}: 先頭配置の調整理由が含まれる`
    );
  }
});

test('疲労7以上なら跳躍系を除外し全体を軽めに変更する', () => {
  const res = Generator.generateProgram({
    ...baseInput,
    fatigue: 7,
    purpose: 'point',
    availableMinutes: 20
  });

  assert.equal(res.meta.isLightMode, true);
  assert.equal(res.meta.plyoExcluded, true);
  assert.equal(
    res.items.some((i) => i.isPlyometric),
    false,
    '跳躍系種目が1つも含まれないこと'
  );
  assert.equal(
    res.items.some((i) => i.intensity === 'high'),
    false,
    '高強度種目が含まれないこと'
  );
  assert.ok(res.reasons.some((r) => r.includes('跳躍系')));
});

test('痛み5以上なら跳躍系を除外し軽めに変更＆スタッフ相談を表示する', () => {
  const res = Generator.generateProgram({
    ...baseInput,
    painSites: ['achilles'],
    painLevel: 5,
    purpose: 'point',
    availableMinutes: 20
  });

  assert.equal(res.items[0].phase, 'priority_mobilise');
  assert.equal(res.items[0].targetSite, 'achilles');
  assert.equal(res.meta.plyoExcluded, true);
  assert.equal(res.items.some((i) => i.isPlyometric), false);
  assert.equal(res.needsStaffConsult, true);
  assert.ok(res.staffMessage.includes('スタッフに相談してください'));
});

test('睡眠の質が「悪い」ならRaiseが長くなり、最後の強度が下がる', () => {
  const normalRes = Generator.generateProgram({
    ...baseInput,
    sleepQuality: 'normal',
    purpose: 'point'
  });
  const badRes = Generator.generateProgram({
    ...baseInput,
    sleepQuality: 'bad',
    purpose: 'point'
  });

  assert.ok(
    badRes.meta.raiseDurationSec > normalRes.meta.raiseDurationSec,
    `Raise時間が延長されること (${badRes.meta.raiseDurationSec}s > ${normalRes.meta.raiseDurationSec}s)`
  );

  const lastPot = badRes.items.filter((i) => i.phase === 'potentiate');
  assert.ok(lastPot.length > 0);
  assert.equal(
    lastPot.some((i) => i.intensity === 'high' || i.isPlyometric),
    false,
    '最後の強度が下がっていること'
  );
  assert.ok(badRes.reasons.some((r) => r.includes('睡眠の質が「悪い」')));
});

test('レース日は短時間版になり、流し80–100mで仕上げる', () => {
  const longPoint = Generator.generateProgram({
    ...baseInput,
    purpose: 'point',
    availableMinutes: 20
  });
  const raceRes = Generator.generateProgram({
    ...baseInput,
    purpose: 'race',
    availableMinutes: 20
  });

  assert.equal(raceRes.meta.isRaceShortVersion, true);
  assert.ok(
    raceRes.meta.totalDurationSec < longPoint.meta.totalDurationSec,
    '20分指定でもレース日は短時間版になること'
  );

  const lastItem = raceRes.items[raceRes.items.length - 1];
  assert.equal(lastItem.phase, 'potentiate');
  assert.ok(lastItem.name.includes('流し 80–100m'), `最後が流し80–100mであること: ${lastItem.name}`);
  assert.ok(raceRes.reasons.some((r) => r.includes('短時間版') && r.includes('流し80–100m')));
});

test('レース日かつ疲労8でも跳躍系を除外し、軽めの流し80–100mで仕上げる', () => {
  const raceTired = Generator.generateProgram({
    ...baseInput,
    fatigue: 8,
    purpose: 'race',
    availableMinutes: 15
  });

  assert.equal(raceTired.items.some((i) => i.isPlyometric), false);
  const lastItem = raceTired.items[raceTired.items.length - 1];
  assert.ok(lastItem.name.includes('流し 80–100m'));
  assert.equal(lastItem.intensity, 'low');
  assert.equal(raceTired.needsStaffConsult, true);
});

test('使える時間（10分／15分／20分）で合計時間が段階的に変化する', () => {
  const t10 = Generator.generateProgram({ ...baseInput, purpose: 'jog', availableMinutes: 10 });
  const t15 = Generator.generateProgram({ ...baseInput, purpose: 'jog', availableMinutes: 15 });
  const t20 = Generator.generateProgram({ ...baseInput, purpose: 'jog', availableMinutes: 20 });

  assert.ok(
    t10.meta.totalDurationSec < t15.meta.totalDurationSec,
    `10分(${t10.meta.totalDurationSec}s) < 15分(${t15.meta.totalDurationSec}s)`
  );
  assert.ok(
    t15.meta.totalDurationSec < t20.meta.totalDurationSec,
    `15分(${t15.meta.totalDurationSec}s) < 20分(${t20.meta.totalDurationSec}s)`
  );
});

test('貧血サイン・月経不順・高心拍でスタッフ相談を促し、医療診断表現を使わない', () => {
  const res = Generator.generateProgram({
    ...baseInput,
    anemiaSign: 'strong',
    menstrualStatus: 'irregular',
    restingHr: 78
  });

  assert.equal(res.needsStaffConsult, true);
  assert.ok(res.staffMessage.includes('スタッフに相談してください'));
  assert.equal(res.items.some((i) => i.isPlyometric), false);

  const allText = [
    res.staffMessage,
    ...res.staffNotices,
    ...res.reasons,
    ...res.items.flatMap((i) => [i.name, i.prescription, ...i.points])
  ].join('\n');

  const forbiddenTerms = ['診断', '症候群', 'の疑い', '治療', '疾患', '貧血です'];
  for (const term of forbiddenTerms) {
    assert.equal(allText.includes(term), false, `医療診断表現「${term}」を含まないこと`);
  }
});
