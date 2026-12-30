/**
 * 女子長距離選手向け RAMP ウォームアップ自動生成エンジン
 * - RAMP形式（Raise -> Activate -> Mobilise -> Potentiate）
 * - 痛み部位のモビリティを先頭に配置
 * - 疲労7以上 / 痛み5以上で跳躍系除外・全体軽め
 * - 睡眠の質「悪い」でRaise延長＆最後の強度ダウン
 * - レース日は短時間版＋流し80–100mで仕上げ
 * - 医療診断表現を使わず、気になる項目があれば「スタッフに相談してください」を表示
 */
(function (root) {
  'use strict';

  const Exercises =
    typeof module !== 'undefined' && module.exports
      ? require('./exercises.js')
      : root.WarmupApp.Exercises;

  const PHASE_META = {
    priority_mobilise: {
      code: '先頭',
      shortLabel: '先頭モビリティ',
      title: '先頭モビリティ（気になる部位のケア）',
      subtitle: '動き出す前に、気になる部位をやさしくほぐします'
    },
    raise: {
      code: 'R',
      shortLabel: '体温を上げる',
      title: '体温を上げる（Raise）',
      subtitle: '心拍数と体温をゆるやかに引き上げ、血流を促します'
    },
    activate: {
      code: 'A',
      shortLabel: '筋を目覚めさせる',
      title: '筋を目覚めさせる（Activate）',
      subtitle: 'お尻・体幹など走りを支える筋肉にスイッチを入れます'
    },
    mobilise: {
      code: 'M',
      shortLabel: '関節をほぐす',
      title: '関節をほぐす（Mobilise）',
      subtitle: '股関節・胸郭・足首など走る可動域をなめらかにします'
    },
    potentiate: {
      code: 'P',
      shortLabel: '動きを仕上げる',
      title: '動きを仕上げる（Potentiate）',
      subtitle: '今日の目的に合わせたリズムと動きに仕上げます'
    }
  };

  const PURPOSE_LABELS = {
    point: 'ポイント練習',
    jog: 'ジョグ',
    race: 'レース',
    light: '軽め'
  };

  const SLEEP_QUALITY_LABELS = {
    good: '良い',
    normal: '普通',
    bad: '悪い'
  };

  const MENSTRUAL_LABELS = {
    normal: '通常期',
    pms: '生理前（だるさ・張り）',
    period_light: '生理中（軽め）',
    period_heavy: '生理中（つらい）',
    irregular: '不順・無月経が気になる'
  };

  const ANEMIA_LABELS = {
    none: 'なし',
    mild: '少しある',
    strong: 'はっきりある'
  };

  function cloneExercise(ex, overrides) {
    return Object.assign({}, ex, {
      points: Array.isArray(ex.points) ? ex.points.slice() : []
    }, overrides || {});
  }

  function formatDurationLabel(seconds) {
    if (seconds < 60) {
      return `${seconds}秒`;
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (secs === 0) {
      return `${mins}分`;
    }
    return `${mins}分${secs}秒`;
  }

  /**
   * 入力からRAMPプログラムを生成する
   * @param {Object} rawInput
   */
  function generateProgram(rawInput) {
    const input = {
      fatigue: clampNumber(rawInput.fatigue, 0, 10, 3),
      painSites: Array.isArray(rawInput.painSites)
        ? rawInput.painSites.filter((s) => s && s !== 'none' && Exercises.PAIN_MOBILITY_EXERCISES[s])
        : [],
      painLevel: clampNumber(rawInput.painLevel, 0, 10, 0),
      sleepHours: clampNumber(rawInput.sleepHours, 2, 14, 7.5),
      sleepQuality: ['good', 'normal', 'bad'].includes(rawInput.sleepQuality) ? rawInput.sleepQuality : 'normal',
      restingHr:
        rawInput.restingHr !== '' && rawInput.restingHr !== null && rawInput.restingHr !== undefined && !Number.isNaN(Number(rawInput.restingHr))
          ? clampNumber(Number(rawInput.restingHr), 30, 130, 50)
          : null,
      baselineHr:
        typeof rawInput.baselineHr === 'number' && !Number.isNaN(rawInput.baselineHr)
          ? rawInput.baselineHr
          : null,
      menstrualStatus: MENSTRUAL_LABELS[rawInput.menstrualStatus] ? rawInput.menstrualStatus : 'normal',
      anemiaSign: ANEMIA_LABELS[rawInput.anemiaSign] ? rawInput.anemiaSign : 'none',
      purpose: PURPOSE_LABELS[rawInput.purpose] ? rawInput.purpose : 'jog',
      availableMinutes: [10, 15, 20, 30].includes(Number(rawInput.availableMinutes))
        ? Number(rawInput.availableMinutes)
        : 15
    };

    const hasPainSite = input.painSites.length > 0;
    const effectivePainLevel = hasPainSite ? input.painLevel : 0;

    // ルール判定フラグ
    const isHighFatigue = input.fatigue >= 7;
    const isHighPain = hasPainSite && effectivePainLevel >= 5;
    const isLightMode = isHighFatigue || isHighPain;
    const isBadSleep = input.sleepQuality === 'bad';
    const isShortSleep = input.sleepHours < 6.0;
    const isRaceDay = input.purpose === 'race';
    const isLightPurpose = input.purpose === 'light';
    const hasAnemiaSign = input.anemiaSign !== 'none';
    const isHeavyPeriod = input.menstrualStatus === 'period_heavy';
    const isPeriodOrPms =
      input.menstrualStatus === 'pms' ||
      input.menstrualStatus === 'period_light' ||
      input.menstrualStatus === 'period_heavy';

    const hrDelta =
      input.restingHr !== null && input.baselineHr !== null
        ? Math.round(input.restingHr - input.baselineHr)
        : null;
    const isElevatedHr =
      (input.restingHr !== null && input.restingHr >= 72) ||
      (hrDelta !== null && hrDelta >= 7);

    // 跳躍系除外フラグ
    const excludePlyo =
      isLightMode ||
      isBadSleep ||
      isLightPurpose ||
      hasAnemiaSign ||
      isHeavyPeriod ||
      isElevatedHr ||
      input.painSites.some((s) => ['achilles', 'calf', 'plantar', 'knee'].includes(s) && effectivePainLevel >= 3);

    // 最後の強度（Potentiate）を下げるフラグ
    const lowerFinalIntensity =
      isLightMode || isBadSleep || isLightPurpose || hasAnemiaSign || isHeavyPeriod || isElevatedHr;

    const reasons = [];
    const staffNotices = [];
    const items = [];

    // -------------------------------------------------
    // 0. 調整理由 & スタッフ相談項目の収集
    // -------------------------------------------------
    if (hasPainSite) {
      const siteNames = input.painSites.map((s) => Exercises.SITE_LABELS[s]).join('・');
      reasons.push(
        `気になる部位（${siteNames}）があるため、該当部位のモビリティ種目をプログラムの先頭に配置しました。`
      );
    }

    if (isHighFatigue && isHighPain) {
      reasons.push(
        `疲労感（${input.fatigue}/10）と痛みの強さ（${effectivePainLevel}/10）がいずれも高いため、跳躍系種目を除外し、全体を通して負担の少ない軽めの構成に変更しました。`
      );
    } else if (isHighFatigue) {
      reasons.push(
        `疲労感が7以上（${input.fatigue}/10）のため、跳躍系種目を除外し、全体を軽めの強度に調整しました。`
      );
    } else if (isHighPain) {
      reasons.push(
        `痛みの強さが5以上（${effectivePainLevel}/10）のため、跳躍系種目を除外し、衝撃を抑えた軽めの構成に変更しました。`
      );
    }

    if (isBadSleep) {
      reasons.push(
        '睡眠の質が「悪い」ため、体温と巡りをゆっくり高めるRaiseを長めに確保し、仕上げ（Potentiate）の強度を下げています。'
      );
    } else if (isShortSleep) {
      reasons.push(
        `睡眠時間がやや短め（${input.sleepHours}時間）のため、序盤のRaiseでじっくり体を温めてから動く配分にしています。`
      );
    }

    if (isRaceDay) {
      reasons.push(
        'レース日のため、エネルギーを温存できる短時間版にまとめ、最後は流し80–100mでレースの動きに仕上げる構成にしました。'
      );
    } else if (input.purpose === 'point') {
      reasons.push(
        lowerFinalIntensity
          ? 'ポイント練習予定ですが、今日の体調に配慮して強度の急上昇を避け、フォーム確認中心の仕上げにしています。'
          : 'ポイント練習に向けて、股関節・足首の可動域と弾むようなリズムを段階的に引き上げる構成にしました。'
      );
    } else if (input.purpose === 'jog') {
      reasons.push(
        'ジョグの入りをスムーズにするため、お尻・体幹の目覚めと無理のないリズムづくりを中心に組んでいます。'
      );
    } else if (isLightPurpose) {
      reasons.push(
        '「軽め」の練習目的に合わせて、跳躍系を入れず血流促進と関節ほぐしを重視したやさしい内容にしました。'
      );
    }

    if (isHeavyPeriod) {
      reasons.push(
        '生理中のつらさに配慮し、骨盤まわりの巡りを促すやさしい動きを取り入れ、強い負荷を避けています。'
      );
    } else if (isPeriodOrPms) {
      reasons.push(
        '月経周期のコンディションに合わせて、骨盤・股関節まわりを心地よくほぐす種目を組み込んでいます。'
      );
    }

    if (hasAnemiaSign) {
      reasons.push(
        'めまい・動悸などの自覚サインがあるため、心拍が急に上がる高強度種目を避け、穏やかな強度に抑えています。'
      );
    }

    if (isElevatedHr) {
      const hrText =
        hrDelta !== null && hrDelta >= 7
          ? `安静時心拍数（${input.restingHr}拍/分）が普段の目安より高め（+${hrDelta}拍）のため`
          : `安静時心拍数が高め（${input.restingHr}拍/分）のため`;
      reasons.push(`${hrText}、立ち上がりを穏やかにし、仕上げの強度を控えめにしました。`);
    }

    if (!isRaceDay && !lowerFinalIntensity && (input.purpose === 'point' || input.availableMinutes >= 15)) {
      reasons.push(
        '仕上げに「Whip Down 流し 20m」を入れています。膝を前へ、足を下へ、軽く――着地を体の真下に戻すキューを流しの中で確認します。'
      );
    }

    if (input.availableMinutes === 30 && !isRaceDay) {
      reasons.push(
        isLightMode
          ? '「30分 Whip（ハードルなし）」プリセットです。今日の体調に合わせて学習パートを短縮し、跳躍系を外した軽め構成にしています。'
          : '「30分 Whip（ハードルなし）」プリセット：Raise→土台づくり→Whip学習（スナップ／ライン／つなぎ走）→バネと流しの順に、ミニハードルなしで着地を真下に戻す30分構成です。'
      );
    }

    if (!isRaceDay) {
      reasons.push(`使える時間（${input.availableMinutes}分）に合わせて種目数と時間配分を調整しています。`);
    }

    // スタッフ相談サイン（医療診断表現は絶対に使わない）
    if (isHighPain || (hasPainSite && effectivePainLevel >= 4)) {
      const siteNames = input.painSites.map((s) => Exercises.SITE_LABELS[s]).join('・');
      staffNotices.push(`${siteNames}の痛み（強さ ${effectivePainLevel}/10）`);
    }
    if (input.fatigue >= 8) {
      staffNotices.push(`強い疲労感（${input.fatigue}/10）`);
    }
    if (hasAnemiaSign) {
      staffNotices.push('めまい・動悸などの自覚サイン');
    }
    if (isHeavyPeriod) {
      staffNotices.push('生理中の強いだるさ・つらさ');
    }
    if (input.menstrualStatus === 'irregular') {
      staffNotices.push('月経の周期やリズムで気になる点');
    }
    if (isElevatedHr) {
      staffNotices.push(`安静時心拍数の高さ（${input.restingHr}拍/分）`);
    }
    if (input.sleepHours <= 4.5) {
      staffNotices.push(`睡眠時間の不足（${input.sleepHours}時間）`);
    }

    // -------------------------------------------------
    // 1. 先頭モビリティ（痛み部位がある場合、プログラム先頭に配置）
    // -------------------------------------------------
    if (hasPainSite) {
      input.painSites.forEach((siteId) => {
        const mob = Exercises.PAIN_MOBILITY_EXERCISES[siteId];
        if (mob) {
          const siteLabel = Exercises.SITE_LABELS[siteId];
          const sec = isRaceDay && input.painSites.length > 1 ? 45 : 60;
          items.push(
            cloneExercise(mob, {
              id: `${mob.id}_${siteId}`,
              prescription:
                sec === 45 ? '45秒（痛みの出ない範囲でゆっくり）' : mob.prescription,
              durationSec: sec,
              priorityBadge: `${siteLabel}ケア・先頭配置`
            })
          );
        }
      });
    }

    // -------------------------------------------------
    // 1.5 「30分 Whip（ハードルなし）」プリセット（レース日以外）
    // -------------------------------------------------
    let usedPreset = false;
    if (input.availableMinutes === 30 && !isRaceDay) {
      usedPreset = true;
      if (isLightMode || isLightPurpose || hasAnemiaSign || isHeavyPeriod) {
        // 軽め版：Raise 5分＋土台 7分＋学習 7分＋仕上げ 3分（計22分）
        items.push(cloneExercise(Exercises.RAISE_EXERCISES.walk_breath, { durationSec: 180, prescription: '3分' }));
        items.push(cloneExercise(Exercises.RAISE_EXERCISES.march_arm_swing, { durationSec: 120, prescription: '2分' }));
        items.push(cloneExercise(Exercises.ACTIVATE_EXERCISES.single_leg_hip_lift));
        items.push(cloneExercise(Exercises.ACTIVATE_EXERCISES.calf_raise_control));
        items.push(cloneExercise(Exercises.MOBILISE_EXERCISES.knee_to_wall_check));
        items.push(cloneExercise(Exercises.MOBILISE_EXERCISES.leg_swing_front));
        items.push(cloneExercise(Exercises.MOBILISE_EXERCISES.lunge_reach_hip));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.whip_snap));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.whip_transition_run));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.gentle_march_transition, { durationSec: 120, prescription: '2分' }));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.rhythm_cadence_jog, { durationSec: 60, prescription: 'ジョグ30秒×1＋確認（約1分）', name: '仕上げジョグ 30秒（キューなし確認）' }));
      } else {
        // 標準版：Raise 5分＋土台 7分＋学習 10分＋仕上げ 8分（計30分）
        items.push(cloneExercise(Exercises.RAISE_EXERCISES.easy_jog, { durationSec: 180, prescription: '3分' }));
        items.push(cloneExercise(Exercises.RAISE_EXERCISES.marker_walk_whip));
        items.push(cloneExercise(Exercises.ACTIVATE_EXERCISES.single_leg_hip_lift));
        items.push(cloneExercise(Exercises.ACTIVATE_EXERCISES.calf_raise_control));
        items.push(cloneExercise(Exercises.MOBILISE_EXERCISES.knee_to_wall_check));
        items.push(cloneExercise(Exercises.MOBILISE_EXERCISES.leg_swing_front));
        items.push(cloneExercise(Exercises.MOBILISE_EXERCISES.lunge_reach_hip));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.whip_snap));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.whip_line_snap));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.whip_transition_run));
        if (excludePlyo) {
          items.push(cloneExercise(Exercises.ACTIVATE_EXERCISES.single_leg_balance, { durationSec: 90, prescription: '左右各45秒（約90秒）' }));
        } else {
          items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.ankle_hop_plyo, { durationSec: 90, prescription: '10回 × 2セット（約90秒）' }));
        }
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.whip_down_strides));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.strides_point, { durationSec: 240, prescription: '60m × 3本（約4分）' }));
        items.push(cloneExercise(Exercises.POTENTIATE_EXERCISES.rhythm_cadence_jog, { durationSec: 60, prescription: 'ジョグ30秒×1＋確認（約1分）', name: '仕上げジョグ 30秒（キューなし確認）' }));
      }
    }

    if (!usedPreset) {
    // -------------------------------------------------
    // 2. Raise（体温を上げる）
    // -------------------------------------------------
    const raiseBaseSec = getRaiseBaseDuration(input.availableMinutes, isRaceDay, isLightMode);
    const raiseExtraSec = isBadSleep ? 90 : isShortSleep ? 45 : 0;
    const totalRaiseSec = raiseBaseSec + raiseExtraSec;

    if (isLightMode || isLightPurpose || hasAnemiaSign || isHeavyPeriod) {
      if (totalRaiseSec >= 210) {
        const walkSec = Math.round((totalRaiseSec * 0.55) / 15) * 15;
        const marchSec = totalRaiseSec - walkSec;
        items.push(
          cloneExercise(Exercises.RAISE_EXERCISES.walk_breath, {
            durationSec: walkSec,
            prescription: formatDurationLabel(walkSec)
          })
        );
        items.push(
          cloneExercise(Exercises.RAISE_EXERCISES.march_arm_swing, {
            durationSec: marchSec,
            prescription: formatDurationLabel(marchSec)
          })
        );
      } else {
        items.push(
          cloneExercise(Exercises.RAISE_EXERCISES.walk_breath, {
            durationSec: totalRaiseSec,
            prescription: formatDurationLabel(totalRaiseSec)
          })
        );
      }
    } else if (isRaceDay) {
      items.push(
        cloneExercise(Exercises.RAISE_EXERCISES.race_short_jog, {
          durationSec: totalRaiseSec,
          prescription: formatDurationLabel(totalRaiseSec)
        })
      );
    } else if (input.purpose === 'point' && !isBadSleep && input.availableMinutes >= 15) {
      items.push(
        cloneExercise(Exercises.RAISE_EXERCISES.progressive_jog, {
          durationSec: totalRaiseSec,
          prescription: formatDurationLabel(totalRaiseSec)
        })
      );
    } else {
      if (isBadSleep) {
        // 睡眠の質が悪い日は早歩きからゆっくりジョグへつないでRaiseを長めに確保
        const walkSec = 120;
        const jogSec = Math.max(120, totalRaiseSec - walkSec);
        items.push(
          cloneExercise(Exercises.RAISE_EXERCISES.walk_breath, {
            durationSec: walkSec,
            prescription: formatDurationLabel(walkSec)
          })
        );
        items.push(
          cloneExercise(Exercises.RAISE_EXERCISES.easy_jog, {
            durationSec: jogSec,
            prescription: `${formatDurationLabel(jogSec)}（超スローペース）`
          })
        );
      } else {
        items.push(
          cloneExercise(Exercises.RAISE_EXERCISES.easy_jog, {
            durationSec: totalRaiseSec,
            prescription: formatDurationLabel(totalRaiseSec)
          })
        );
      }
    }

    // -------------------------------------------------
    // 3. Activate（筋を目覚めさせる）
    // -------------------------------------------------
    const avoidKneeLoad = input.painSites.includes('knee') && effectivePainLevel >= 3;
    const avoidCalfLoad =
      input.painSites.some((s) => ['achilles', 'calf', 'plantar'].includes(s)) &&
      effectivePainLevel >= 3;

    const activatePool = [];
    activatePool.push(Exercises.ACTIVATE_EXERCISES.glute_bridge);

    if (isRaceDay) {
      // 短時間版は1〜2種目に絞る
      if (!isLightMode) {
        activatePool.push(Exercises.ACTIVATE_EXERCISES.single_leg_balance);
      }
    } else {
      activatePool.push(Exercises.ACTIVATE_EXERCISES.single_leg_balance);

      if (input.availableMinutes >= 15) {
        if (isLightMode || isLightPurpose || avoidCalfLoad) {
          activatePool.push(Exercises.ACTIVATE_EXERCISES.hip_hike);
        } else if (input.purpose === 'point' && !avoidKneeLoad) {
          activatePool.push(Exercises.ACTIVATE_EXERCISES.mini_lunge_core);
        } else {
          activatePool.push(Exercises.ACTIVATE_EXERCISES.calf_raise_control);
        }
      }

      if (input.availableMinutes >= 20) {
        activatePool.push(Exercises.ACTIVATE_EXERCISES.deadbug_standing_core);
      }
    }

    activatePool.forEach((ex) => {
      const scaled = isLightMode
        ? {
            prescription: ex.prescription.replace('15回', '10回').replace('12回', '8〜10回'),
            durationSec: Math.max(45, ex.durationSec - 10)
          }
        : {};
      items.push(cloneExercise(ex, scaled));
    });

    // -------------------------------------------------
    // 4. Mobilise（関節をほぐす）
    // -------------------------------------------------
    const mobilisePool = [];

    if (isRaceDay) {
      if (isLightMode || isPeriodOrPms) {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.pelvic_circle_flow);
      } else {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.leg_swing_front);
      }
    } else {
      if (isPeriodOrPms || isLightMode || isLightPurpose) {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.pelvic_circle_flow);
      } else {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.leg_swing_front);
      }

      if (input.availableMinutes >= 15 || !isRaceDay) {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.thoracic_arm_circle);
      }

      if (input.availableMinutes >= 15 && !isLightMode) {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.world_greatest_light);
      } else if (input.availableMinutes >= 20) {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.world_greatest_light);
      }

      if (input.availableMinutes >= 20 && !isLightMode && !avoidCalfLoad) {
        mobilisePool.push(Exercises.MOBILISE_EXERCISES.dynamic_ham_ankle);
      }
    }

    mobilisePool.forEach((ex) => {
      items.push(cloneExercise(ex));
    });

    // -------------------------------------------------
    // 5. Potentiate（動きを仕上げる）
    // -------------------------------------------------
    const potentiatePool = [];

    if (isRaceDay) {
      // レース日は必ず「流し 80–100m」で仕上げる
      if (lowerFinalIntensity) {
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.race_strides_gentle);
      } else {
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.race_strides);
      }
    } else if (lowerFinalIntensity) {
      // 疲労7以上・痛み5以上・睡眠悪い・軽め・貧血サイン等 -> 跳躍系なし＆低強度で仕上げ
      potentiatePool.push(Exercises.POTENTIATE_EXERCISES.gentle_march_transition);
    } else if (input.purpose === 'point') {
      if (!excludePlyo && input.availableMinutes >= 20) {
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.a_skip_plyo);
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.ankle_hop_plyo);
      }
      potentiatePool.push(Exercises.POTENTIATE_EXERCISES.whip_down_strides);
      potentiatePool.push(Exercises.POTENTIATE_EXERCISES.strides_point);
    } else {
      // ジョグ（通常コンディション）
      if (!excludePlyo && input.availableMinutes >= 20) {
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.a_skip_plyo);
      }
      if (input.availableMinutes >= 15) {
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.whip_down_strides);
      } else {
        potentiatePool.push(Exercises.POTENTIATE_EXERCISES.rhythm_cadence_jog);
      }
    }

    // 安全ガード：excludePlyo が true の場合、跳躍系が1つも入らないことを保証
    potentiatePool.forEach((ex) => {
      if (excludePlyo && ex.isPlyometric) {
        return;
      }
      items.push(cloneExercise(ex));
    });

    }

    // 合計時間計算
    const totalDurationSec = items.reduce((sum, item) => sum + item.durationSec, 0);
    const raiseDurationSec = items
      .filter((item) => item.phase === 'raise')
      .reduce((sum, item) => sum + item.durationSec, 0);

    // 強度のサマリーラベル
    let intensitySummary = '標準';
    if (isLightMode || isLightPurpose || hasAnemiaSign || isHeavyPeriod) {
      intensitySummary = '軽め（負担軽減）';
    } else if (isBadSleep || isElevatedHr) {
      intensitySummary = 'やや抑えめ';
    } else if (isRaceDay) {
      intensitySummary = '短時間・キレ重視';
    } else if (input.purpose === 'point') {
      intensitySummary = 'しっかり準備';
    }

    return {
      generatedAt: new Date().toISOString(),
      input,
      meta: {
        totalDurationSec,
        totalMinutesRounded: Math.max(1, Math.round(totalDurationSec / 60)),
        raiseDurationSec,
        isRaceShortVersion: isRaceDay,
        isLightMode,
        plyoExcluded: excludePlyo,
        intensitySummary,
        purposeLabel: PURPOSE_LABELS[input.purpose]
      },
      reasons,
      needsStaffConsult: staffNotices.length > 0,
      staffNotices,
      staffMessage:
        staffNotices.length > 0
          ? '気になる状態や変化があります。無理に予定どおり行わず、スタッフに相談してください。'
          : '',
      items
    };
  }

  function getRaiseBaseDuration(availableMinutes, isRaceDay, isLightMode) {
    if (isRaceDay) {
      return isLightMode ? 120 : 150; // 短時間版
    }
    if (availableMinutes === 10) {
      return isLightMode ? 120 : 150;
    }
    if (availableMinutes === 20 || availableMinutes === 30) {
      return isLightMode ? 240 : 330;
    }
    return isLightMode ? 180 : 240; // 15分標準
  }

  function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (Number.isNaN(num)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, num));
  }

  const exported = {
    PHASE_META,
    PURPOSE_LABELS,
    SLEEP_QUALITY_LABELS,
    MENSTRUAL_LABELS,
    ANEMIA_LABELS,
    formatDurationLabel,
    generateProgram
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.WarmupApp = root.WarmupApp || {};
    root.WarmupApp.Generator = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
