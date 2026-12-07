# Tabsweep 実装プラン

> 対象: [spec.md](spec.md) v0.1
> 作成日: 2026-12-07

---

## 0. 実機での事前確認（§7.3）

- パッケージ化していない拡張として読み込み、X から cmd+click で開いたタブに `openerTabId` が付くことを確かめる
- 付かない場合は §7 の判定方法を見直す

## 1. 雛形と開発環境

Vite + TypeScript で開発し、build した `dist/` を Chrome に読み込む（CRXJS は使わず、素の Vite のマルチページ build）。

```
tabsweep/
├─ public/              # そのまま dist/ にコピーされる
│  ├─ manifest.json     # spec §10.1
│  └─ icons/
├─ src/                 # Vite の root
│  ├─ index.html        # dev 専用のプレビュー画面（build には含めない）
│  ├─ popup.html / popup.ts / popup.css
│  ├─ options.html / options.ts / options.css
│  ├─ lib/              # match.ts / format.ts / settings.ts とテスト
│  └─ dev/mock-chrome.ts # dev 用の chrome API モック
├─ vite.config.ts
└─ dist/                # npm run build の出力。これを Chrome に読み込む
```

| コマンド | 内容 |
|---|---|
| `npm run dev` | `http://localhost:5173/` でポップアップと設定画面を並べてプレビュー |
| `npm run build` | 型チェック → `dist/` に出力 |
| `npm test` | `lib/` の単体テスト（vitest） |

- dev では `import.meta.env.DEV` のときだけ `src/dev/mock-chrome.ts` を読み込み、ダミーのタブと localStorage で chrome API を代用する。build では消える
- アイコン（16 / 48 / 128）はモノクロの単純な図形。SVG で描き PNG にしたもの

## 2. `lib/`（副作用のない関数）

| ファイル | 関数 | 内容 |
|---|---|---|
| `match.ts` | `normalizeDomain(input)` | 前後の空白、スキーム、パス、末尾 `/` を取り除いて小文字に（§5.2） |
| | `hostMatches(host, domain)` | 完全一致、または `.domain` で終わる（§7.2） |
| | `hostOf(url)` | URL からホスト名。取れなければ `""` |
| | `shouldAutoCheck(tab, ctx)` | §7.1 の手順1〜6。内部ページ（http/https 以外）は対象外（§11） |
| `format.ts` | `formatTabs(rows, format)` | index 順、URL 完全一致で重複除去、`[` `]` をエスケープ、改行を空白に、空タイトルは URL（F6, §11） |
| `settings.ts` | `DEFAULT_SETTINGS`, `loadSettings()`, `saveSettings()` | `chrome.storage.sync` の読み書き |

- テストは vitest（`src/lib/*.test.ts`）

## 3. ポップアップの処理（`popup.ts`）

- §9.1: 設定とタブを並列で取得 → 開いた元のホスト名を解決（同じウィンドウ → `chrome.tabs.get` → 失敗したら手順4の扱い）→ 初期チェック → 描画
- 状態は `PopupState` 1つ。変わるたびに `render()`（件数が少ないので差分更新はしない）
- キー操作（§6）: 修飾キー付きは無視、`↑↓` / `k j` / `Home` / `End` / `Space` / `A` / `Enter`
- Enter（§9.2）: `copying` で二重実行を防ぐ → `writeText` → 成功したときだけ、設定 `closeAfterCopy` がオンなら `tabs.remove`（すでにないタブは無視）→ `window.close()`
- ARIA: `role="listbox"` + `aria-multiselectable="true"`、行は `role="option"` + `aria-selected`、フォーカスは `aria-activedescendant`

## 4. 設定画面（`options.*`）

- ドメインの追加・削除（入力を整え、重複は追加しない）、形式のラジオボタン、「コピーしたタブを閉じる」のオン・オフ（`closeAfterCopy`、初期値オン）、変更はその場で保存
- ショートカット: `chrome.commands.getAll()` で現在のキーを表示。`chrome://extensions/shortcuts` は `<a>` では開けないので `chrome.tabs.create` で開く

## 5. デザイン方針: 「AIへのアダプターとなる無機質な Glass UI」

Chrome のポップアップは不透明なウィンドウで、`backdrop-filter` で後ろのページは透けない。そのためポップアップの中に背景（淡いグレーとドットグリッド）を敷き、その上に半透明のガラス面を重ねて質感を作る。

| 要素 | 方針 |
|---|---|
| 色 | ほぼモノクロ。ライトはオフホワイトの地にすりガラス（半透明の白、1px のハイライトの縁、柔らかい影）。ダークはスモークガラス |
| 背景 | 細かいドットグリッド |
| 唯一の色 | 虹色のにじみ（緑・ピンク・紫）。**AIへ渡す出口にだけ使う**: フォーカス行の縁にごく淡く、「コピーして閉じる」ボタンには常に |
| 文字 | タイトルはシステムフォント。ドメイン、件数、キーのヒントは等幅の小さいグレー文字 |
| 行 | 区切り線なし。フォーカス行は一段明るいガラス面。チェックボックスは角丸の小さな四角 |
| バッジ | 固定・アクティブは細い線のアイコン |
| フッター | キーのヒントは出さない（どれも一般的な操作のため）。全タブ選択時の注意とエラーだけを出す |
| 言語 | UIのラベルはすべて英語。コピーボタンは `Copy (n)` |
| 動き | 最小限。開くときのアニメーションはなし。`prefers-reduced-motion` で止める |

## 6. 判断した点

- favicon は `tab.favIconUrl` をそのまま使い、取れなければ汎用アイコン（権限を増やさない）
- ショートカット設定は `tabs.create` で開く

## 7. 受け入れ確認

- `npm run build` した `dist/` を、`chrome://extensions` → デベロッパーモード →「パッケージ化されていない拡張機能を読み込む」で読み込み、spec §12 の7項目を手で確認する
- クリップボード失敗は `writeText` を一時的に reject させて確認する
