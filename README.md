# RAMP ウォームアップ（女子長距離選手向け）

その日の体調に合わせて、RAMP形式（Raise → Activate → Mobilise → Potentiate）のウォームアッププログラムを自動生成するスマホ向けWebアプリです。

## 起動方法

### 1. そのままブラウザで開く
`index.html` をダブルクリック（またはブラウザにドラッグ＆ドロップ）するだけで動作します。外部ライブラリやビルドは不要です。

### 2. ローカルサーバーで起動する（スマホからもアクセス可能）
```bash
cd /Users/tsuji.kazuya/.gemini/antigravity/scratch/runner-warmup-app
python3 -m http.server 8080
```
- PCブラウザ：`http://localhost:8080`
- 同じWi-Fiのスマホ：`http://<PCのローカルIP>:8080`

## テストの実行
```bash
node --test tests/generator.test.mjs
```

## 主な機能
- 体調入力（疲労感、痛み部位・強さ、睡眠時間・質、安静時心拍数、月経の状態、貧血の自覚サイン、練習目的、使える時間）
- 体調ルールに応じたRAMPメニュー自動生成と「なぜこの内容になったか」の調整理由表示
- 種目ごとのカウントダウンタイマー（効果音ON/OFF切替対応）と実施チェック
- 実施履歴のブラウザ内保存（`localStorage`）と一覧表示
- 体重入力・ランキング表示なし、医療診断表現を使わず気になる項目がある場合は「スタッフに相談してください」と案内
