/**
 * 女子長距離選手向け RAMP ウォームアップ種目カタログ
 * 各種目には種目名・時間/回数・タイマー秒数・実施ポイント・跳躍系フラグ・強度を持たせる。
 */
(function (root) {
  'use strict';

  const PAIN_SITES = [
    { id: 'none', label: 'なし' },
    { id: 'achilles', label: 'アキレス腱' },
    { id: 'calf', label: 'ふくらはぎ' },
    { id: 'knee', label: '膝' },
    { id: 'hip', label: '股関節' },
    { id: 'lower_back', label: '腰' },
    { id: 'plantar', label: '足底' }
  ];

  const SITE_LABELS = PAIN_SITES.reduce((acc, item) => {
    acc[item.id] = item.label;
    return acc;
  }, {});

  /**
   * 痛みのある部位に対応し、プログラム先頭に配置するモビリティ種目
   */
  const PAIN_MOBILITY_EXERCISES = {
    achilles: {
      id: 'mob_achilles_care',
      phase: 'priority_mobilise',
      targetSite: 'achilles',
      name: '足首サークル＆やさしいカーフポンプ',
      prescription: '左右各30秒（計60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '痛みの出ない範囲で足首をゆっくり大きく回す',
        '反動をつけて強く伸ばさず、かかとを軽く上下させて血流を促す',
        '違和感が増す場合は角度を小さく調整する'
      ]
    },
    calf: {
      id: 'mob_calf_care',
      phase: 'priority_mobilise',
      targetSite: 'calf',
      name: 'ニー・トゥ・ウォール（足首・ふくらはぎ動的ほぐし）',
      prescription: '左右各10回（約60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        'かかとを床につけたまま、膝をつま先方向へゆっくり前後に動かす',
        '強い張りを感じる手前で止め、呼吸を止めずに行う',
        '膝が内側に倒れないよう、つま先と同じ向きを意識する'
      ]
    },
    knee: {
      id: 'mob_knee_care',
      phase: 'priority_mobilise',
      targetSite: 'knee',
      name: 'やさしい膝屈伸＆足首連動スライド',
      prescription: '60秒（ゆっくり12〜15回）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '浅い角度で膝の曲げ伸ばしをなめらかに繰り返し、関節を温める',
        '太もも前面に力みが出ないよう、股関節も一緒に軽く曲げる',
        '引っかかりや鋭い痛みが出る角度は避ける'
      ]
    },
    hip: {
      id: 'mob_hip_care',
      phase: 'priority_mobilise',
      targetSite: 'hip',
      name: '立位ヒップサークル＆股関節前後スイング（軽め）',
      prescription: '左右各30秒（計60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '壁や柵に手を添えて安定させ、股関節の付け根からゆっくり回す',
        '腰が反らないように下腹部を軽く引き締める',
        '可動域は徐々に広げ、無理に振り上げない'
      ]
    },
    lower_back: {
      id: 'mob_lower_back_care',
      phase: 'priority_mobilise',
      targetSite: 'lower_back',
      name: '立位キャット＆カウ（骨盤・背骨のゆらし）',
      prescription: '60秒（呼吸に合わせて10回）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '膝を軽く曲げて手を太ももに置き、骨盤を前後にやさしく傾ける',
        '息を吐きながら背中を丸め、吸いながら胸を軽く開く',
        '腰を反らせすぎず、みぞおち周辺から動かす意識を持つ'
      ]
    },
    plantar: {
      id: 'mob_plantar_care',
      phase: 'priority_mobilise',
      targetSite: 'plantar',
      name: '足指グーパー＆足底アーチほぐし',
      prescription: '60秒（左右交互にゆっくり）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '足指を大きく開く・握るを繰り返し、足裏の循環を高める',
        'かかとから母趾球へ体重をやさしく移し、土踏まずの弾力を確かめる',
        '足裏に強い張りがあるときは座った姿勢で行ってもOK'
      ]
    }
  };

  /**
   * Raise（体温を上げる）
   */
  const RAISE_EXERCISES = {
    walk_breath: {
      id: 'raise_walk_breath',
      phase: 'raise',
      name: '腕振り早歩き＋深いリズム呼吸',
      prescription: '2分',
      durationSec: 120,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '肩の力を抜き、肘を後ろに引く意識で腕をテンポよく振る',
        '鼻から吸って口から長めに吐き、心拍を穏やかに上げる',
        'かかと着地から足裏全体へなめらかに体重を乗せる',
        'Whip確認：歩行は「小さい鞭」。膝を前に運び、足を体の真下に置く（つま先を跳ね上げない）'
      ]
    },
    march_arm_swing: {
      id: 'raise_march_arm_swing',
      phase: 'raise',
      name: 'その場ハイマーチ（弾まないもも上げ歩き）',
      prescription: '90秒',
      durationSec: 90,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '跳ねずに片脚ずつ姿勢を保ち、股関節から太ももを引き上げる',
        '背筋を伸ばし、骨盤が左右にぶれないように意識する',
        '体がじんわり温まるペースをキープする'
      ]
    },
    easy_jog: {
      id: 'raise_easy_jog',
      phase: 'raise',
      name: 'ゆるやかウォーミングアップジョグ',
      prescription: '3分',
      durationSec: 180,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '会話ができる余裕のあるペースで、足音を静かに走る',
        '最初は歩幅を狭くし、体が温まるにつれて自然なストライドへ',
        '呼吸と腕振りのリズムを整えることに集中する'
      ]
    },
    progressive_jog: {
      id: 'raise_progressive_jog',
      phase: 'raise',
      name: 'ビルドアップ気味のウォームアップジョグ',
      prescription: '4分',
      durationSec: 240,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '最初の2分は超スロー、後半2分で少しだけテンポを上げる',
        '接地を体の真下に置き、重心の移動をスムーズにする',
        'うっすら汗ばむ程度を目安にし、息を上げすぎない'
      ]
    },
    marker_walk_whip: {
      id: 'raise_marker_walk_whip',
      phase: 'raise',
      name: 'マーカーウォーク 20m（小さい鞭）',
      prescription: '20m × 4本（約2分）',
      durationSec: 120,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '歩行は小さい鞭。膝を前に運び、足を体の真下に置く',
        '10mマーカーから先だけ「膝前・足下・軽く」を意識する。前半は何も考えない',
        'マーカーは区間の目印。1歩ごとの足の置き場所には置かない（届きに行く癖が付く）'
      ]
    },
    race_short_jog: {
      id: 'raise_race_short_jog',
      phase: 'raise',
      name: 'レース前ショートジョグ（リズム確認）',
      prescription: '2分30秒',
      durationSec: 150,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        'エネルギーを使いすぎないよう短時間で体温を上げる',
        '接地リズムと姿勢の軸を確かめながらリラックスして走る',
        '後半30秒だけほんの少し軽快なピッチにする'
      ]
    },
    light_shuttle_walk: {
      id: 'raise_light_shuttle_walk',
      phase: 'raise',
      name: '大股ウォーキング＆リズム切り替え',
      prescription: '2分',
      durationSec: 120,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '20mごとに通常の早歩きと大股歩きを切り替える',
        '股関節の伸展を感じながら、上半身はリラックスを保つ',
        '足裏全体で地面をとらえる感覚をつくる'
      ]
    }
  };

  /**
   * Activate（筋を目覚めさせる）
   */
  const ACTIVATE_EXERCISES = {
    glute_bridge: {
      id: 'act_glute_bridge',
      phase: 'activate',
      name: 'お尻スイッチ（立位ヒップヒンジ／グルートブリッジ）',
      prescription: '12回（約60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        'お尻と太もも裏にじんわり力が入る感覚を確かめる',
        '腰を反らせず、みぞおちと骨盤の距離を一定に保つ',
        '立位で行う場合は股関節から上体を折り、お尻を後ろに引く'
      ]
    },
    single_leg_balance: {
      id: 'act_single_leg_balance',
      phase: 'activate',
      name: '片脚バランス＆骨盤キープ（ニーアップ保持）',
      prescription: '左右各30秒（計60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '支持脚のお尻（中殿筋）で骨盤が水平になるよう支える',
        '母趾球・小趾球・かかとの3点で安定して立つ',
        '頭頂が上に引っ張られるイメージで体幹を長く保つ'
      ]
    },
    calf_raise_control: {
      id: 'act_calf_raise_control',
      phase: 'activate',
      name: 'コントロール・カーフレイズ（両脚／片脚）',
      prescription: '15回（約60秒）',
      durationSec: 60,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '親指の付け根（母趾球）にまっすぐ体重を乗せてかかとを上げる',
        '下ろす動作をゆっくりコントロールし、足首の安定性を高める',
        'ふくらはぎやアキレス腱に張りがある日は両脚で浅めに行う'
      ]
    },
    single_leg_hip_lift: {
      id: 'act_single_leg_hip_lift',
      phase: 'activate',
      name: '片脚ヒップリフト（骨盤水平）',
      prescription: '左右各8回（約90秒）',
      durationSec: 90,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '仰向けで片脚を持ち上げ、お尻で床を押して腰を持ち上げる',
        '骨盤が左右に傾かない範囲で。着地で骨盤を水平に保つ土台づくり',
        '腰を反らせるのではなく、お尻の力で持ち上げる'
      ]
    },
    mini_lunge_core: {
      id: 'act_mini_lunge_core',
      phase: 'activate',
      name: 'ショートランジ＋体幹安定キープ',
      prescription: '左右各8回（約75秒）',
      durationSec: 75,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '前脚の膝とつま先の向きをそろえ、骨盤をまっすぐ保つ',
        '接地時にお尻でしっかり体重を受け止める意識を持つ',
        '疲れや膝の違和感がある日は歩幅を小さくする'
      ]
    },
    deadbug_standing_core: {
      id: 'act_standing_core',
      phase: 'activate',
      name: '立位クロスニー＆体幹アクティベーション',
      prescription: '左右交互16回（約60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '対角の肘と膝をゆっくり近づけ、お腹の奥にスイッチを入れる',
        '背中が丸まらないよう胸の向きを保ったまま行う',
        '息を細く吐きながら引き上げると体幹が安定しやすい'
      ]
    },
    hip_hike: {
      id: 'act_hip_hike',
      phase: 'activate',
      name: '骨盤ドロップ＆アップ（中殿筋スイッチ）',
      prescription: '左右各10回（約60秒）',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '片脚で立ち、浮かせた側の骨盤を少し下げてからお尻の力で引き上げる',
        'ランニング中の骨盤のブレを防ぐための繊細な意識づけ',
        '壁に軽く手を添えて、バランスよりもお尻の働きに集中する'
      ]
    }
  };

  /**
   * Mobilise（関節をほぐす）
   */
  const MOBILISE_EXERCISES = {
    leg_swing_front: {
      id: 'mob_leg_swing_front',
      phase: 'mobilise',
      name: 'レッグスイング（前後・左右）',
      prescription: '前後左右 各10回（約90秒）',
      durationSec: 90,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '壁や柵に手を添え、力を抜いて振り子のように脚を振る',
        '反動で腰を反らせず、股関節の付け根から動かす',
        '最初は小さく振り、徐々に心地よい可動域まで広げる'
      ]
    },
    world_greatest_light: {
      id: 'mob_world_greatest_light',
      phase: 'mobilise',
      name: '立位オープンブック＆股関節ストレッチフロー',
      prescription: '左右各6回（約75秒）',
      durationSec: 75,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '前後に脚を開き、胸をやさしく開いて胸郭と股関節を同時にほぐす',
        '呼吸に合わせて滑らかに動き、腕振りの可動域を広げる',
        '呼吸が止まらない心地よい範囲にとどめる'
      ]
    },
    knee_to_wall_check: {
      id: 'mob_knee_to_wall_check',
      phase: 'mobilise',
      name: 'ニー・トゥ・ウォール（足首チェック）＋カーフレイズ',
      prescription: '左右各5回＋カーフレイズ10回（約90秒）',
      durationSec: 90,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '壁に向かい、つま先を壁から約10cm離して置く。踵を浮かせず膝が壁に届けば足首の可動域は足りている',
        '届かない・左右差が大きい場合は無理に押さず、その日の記録として残す',
        '続けてカーフレイズ10回。ゆっくり上げて、ゆっくり下ろす'
      ]
    },
    lunge_reach_hip: {
      id: 'mob_lunge_reach_hip',
      phase: 'mobilise',
      name: 'ランジ＆リーチ（股関節伸展）',
      prescription: '左右各5回（約90秒）',
      durationSec: 90,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '一歩前に踏み出し、両手を頭上へ伸ばして前脚と反対側へ軽く体を倒す',
        '後ろ脚側の股関節の前（腸腰筋）が伸びる感覚を確認する。着地後に脚が後ろへ流れる範囲づくり',
        '腰を反らせすぎず、呼吸を止めない範囲で'
      ]
    },
    thoracic_arm_circle: {
      id: 'mob_thoracic_arm_circle',
      phase: 'mobilise',
      name: '肩甲骨まわし＆胸郭ツイストウォーク',
      prescription: '60秒',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '肘を大きく回して肩甲骨を動かし、上半身の力みをほどく',
        '歩きながら胸から軽くひねり、自然な腕振りの連動をつくる',
        '首や肩に力が入りすぎないようリラックスする'
      ]
    },
    pelvic_circle_flow: {
      id: 'mob_pelvic_circle_flow',
      phase: 'mobilise',
      name: '骨盤ほぐし＆股関節内外旋フロー',
      prescription: '60秒',
      durationSec: 60,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '足を肩幅に開き、骨盤で大きな円を描くようにゆっくり回す',
        '生理前後や腰のだるさがある日も巡りを促しやすいやさしい動き',
        'お腹と腰の力を抜き、深い呼吸と一緒に行う'
      ]
    },
    dynamic_ham_ankle: {
      id: 'mob_dynamic_ham_ankle',
      phase: 'mobilise',
      name: 'ヒールウォーク＆ハムストリング動的スイープ',
      prescription: '20m×2本（約75秒）',
      durationSec: 75,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '一歩踏み出してつま先を上げ、太もも裏を軽く伸ばしながら前へ進む',
        '背中を丸めすぎず、お尻を後ろに引く意識で行う',
        'すね・足首と太もも裏を連動させて走りの接地準備をする'
      ]
    }
  };

  /**
   * Potentiate（動きを仕上げる）
   */
  const POTENTIATE_EXERCISES = {
    a_skip_plyo: {
      id: 'pot_a_skip_plyo',
      phase: 'potentiate',
      name: 'Aスキップ（弾みリズムドリル）',
      prescription: '20〜30m × 2本（約90秒）',
      durationSec: 90,
      intensity: 'high',
      isPlyometric: true,
      points: [
        '体の真下で素早く接地し、地面からの反発をリズムよくもらう',
        'ももを無理に高く上げず、つま先を跳ね上げない。足は体の真下へ下ろす（Whip Down）',
        '腕振りと脚のタイミングを合わせて軽快に進む'
      ]
    },
    ankle_hop_plyo: {
      id: 'pot_ankle_hop_plyo',
      phase: 'potentiate',
      name: 'ミニアンクルホップ（弾性スイッチ）',
      prescription: '15回 × 2セット（約60秒）',
      durationSec: 60,
      intensity: 'high',
      isPlyometric: true,
      points: [
        '膝をほとんど曲げず、足裏のバネを使って低くリズミカルに弾む',
        '接地時間を短くし、かかとが地面にベタッと落ちないようにする',
        '姿勢の軸をまっすぐ保ち、肩の力を抜く'
      ]
    },
    strides_point: {
      id: 'pot_strides_point',
      phase: 'potentiate',
      name: '流し（ウインドスプリント）60〜80m',
      prescription: '60〜80m × 2〜3本（約2分）',
      durationSec: 120,
      intensity: 'high',
      isPlyometric: false,
      points: [
        '全力ではなく8割程度の軽快なスピードで、後半にかけて自然に乗せる',
        '1本ごとに呼吸が落ち着くまで歩きまたは軽いジョグでつなぐ',
        '大きなフォームと楽な接地リズムで本練習へつなぐ'
      ]
    },
    race_strides: {
      id: 'pot_race_strides',
      phase: 'potentiate',
      name: '流し 80–100m（レース仕上げ）',
      prescription: '80〜100m × 2〜3本（約2分）',
      durationSec: 120,
      intensity: 'high',
      isPlyometric: false,
      points: [
        'レースペース〜やや速めのリズムを気持ちよく確認する（全力にしない）',
        '本数の間は十分に歩いて息を整え、疲れを残さない',
        '腕振りと接地が軽やかに噛み合う感覚で気持ちよく終える',
        '着地はWhip Down：膝を前へ、足を下へ、軽く。踵を体の前に届かせない'
      ]
    },
    race_strides_gentle: {
      id: 'pot_race_strides_gentle',
      phase: 'potentiate',
      name: '流し 80–100m（軽め・フォーム確認）',
      prescription: '80〜100m × 1〜2本（約90秒）',
      durationSec: 90,
      intensity: 'low',
      isPlyometric: false,
      points: [
        'スピードを上げすぎず、6〜7割の無理のないペースで動きを整える',
        '痛みや息苦しさが出ない範囲にとどめ、必要なら1本で切り上げる',
        '接地の衝撃を抑え、なめらかな重心移動を意識する'
      ]
    },
    whip_down_strides: {
      id: 'pot_whip_down_strides',
      phase: 'potentiate',
      name: 'Whip Down 流し 20m（着地キュー確認）',
      prescription: '20m × 4本（約90秒）',
      durationSec: 90,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '太もも＝鞭の柄、膝から下＝しなり。太ももが前に出て減速すると、下腿は自然に振り下ろされる',
        '中間の10mだけ「膝を前へ、足を下へ、軽く」を唱える。前半・後半は意識しない',
        '目指すのはWhip Down：足が下＋後ろへ振り下ろされ、股関節の真下近くに着地する',
        '避けるのはWhip Up：つま先が跳ね上がり、踵が体の前方に届く着地（ブレーキになる）',
        '膝を「高く」ではなく「前に」運ぶ。足を前に投げ出さない'
      ]
    },
    whip_snap: {
      id: 'pot_whip_snap',
      phase: 'potentiate',
      name: 'その場スナップ（Whip学習）',
      prescription: '左右交互 ×10回 ×2セット（約3分）',
      durationSec: 180,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '膝を前に出したら太ももを「止める」。膝から下が勝手に折れて、足が体の真下に落ちる感覚を確認する',
        '足を自分で前に振り出したら失敗。振るのではなく、落ちるのを待つ',
        'キューは「膝前・足下・軽く」だけ。他の指示は足さない'
      ]
    },
    whip_line_snap: {
      id: 'pot_whip_line_snap',
      phase: 'potentiate',
      name: 'ライン・スナップ（マーカー使用）',
      prescription: '左右各6回 ×2セット（約3分）',
      durationSec: 180,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        'フラットマーカーを横一列に置いたラインの手前に立ち、片脚でラインを越えて、すぐ真下に足を下ろす',
        'ラインが「越えたらすぐ下ろす」を強制する（ミニハードルの代わり）',
        'ラインの先へ足を届かせに行かない。下ろす位置は股関節の真下'
      ]
    },
    whip_transition_run: {
      id: 'pot_whip_transition_run',
      phase: 'potentiate',
      name: 'つなぎ走 20m（歩行→ジョグ→軽い走り）',
      prescription: '20m × 4本（約4分）',
      durationSec: 240,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        '1本の中で歩行→ジョグ→軽い走りへ切り替える',
        '10mマーカーから先だけキューを入れる。前半は何も考えない',
        '速くなるほど足が前に出やすい。切り替えの瞬間こそ真下を意識する'
      ]
    },
    rhythm_cadence_jog: {
      id: 'pot_rhythm_cadence_jog',
      phase: 'potentiate',
      name: '軽快ピッチ切り替えジョグ（非跳躍）',
      prescription: '20秒軽快＋40秒ゆるめ × 2回（2分）',
      durationSec: 120,
      intensity: 'moderate',
      isPlyometric: false,
      points: [
        'ストライドを無理に広げず、足の回転（ピッチ）を少しだけ軽快にする',
        '跳ね上がらないように頭の高さを一定に保って走る',
        'ジョグへスムーズに移行できる心地よいリズムをつくる'
      ]
    },
    gentle_march_transition: {
      id: 'pot_gentle_march_transition',
      phase: 'potentiate',
      name: 'ノンジャンプ・リズムマーチ＆ゆるやかフォームジョグ',
      prescription: '90秒',
      durationSec: 90,
      intensity: 'low',
      isPlyometric: false,
      points: [
        '跳躍動作は入れず、腕振りと脚の切り替えテンポだけをやさしく整える',
        '着地衝撃を最小限にして、呼吸が乱れないペースで仕上げる',
        '途中で違和感が増す場合はウォーキングに切り替える'
      ]
    }
  };

  const exported = {
    PAIN_SITES,
    SITE_LABELS,
    PAIN_MOBILITY_EXERCISES,
    RAISE_EXERCISES,
    ACTIVATE_EXERCISES,
    MOBILISE_EXERCISES,
    POTENTIATE_EXERCISES
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.WarmupApp = root.WarmupApp || {};
    root.WarmupApp.Exercises = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
