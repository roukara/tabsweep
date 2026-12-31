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
│  ├─ tokens.css        # 共通の色・フォント・ボタン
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

## 5. デザイン方針: Human Interface Guidelines

見た目を macOS に似せるだけでなく、HIG の考え方を判断の基準にする。

| 考え方 | Tabsweep での判断 |
|---|---|
| コンテンツが主役 | タブの一覧は不透明な面に置き、装飾（ドットグリッド、虹色のにじみ）は持たない。タイトルに幅を使い切るため、ドメインは2行目に置く |
| 素材は機能層だけに | ガラス（Liquid Glass）は、一覧の上に浮く操作部品だけに使う。バーの面は持たず、見出しや注意の文字の後ろだけ一覧を溶かして読みやすさを保つ。コンテンツ層と設定画面には使わない |
| 色には意味を持たせる | アクセントカラーは「選択中」と「操作できるもの」だけ。塗りつぶしの目立つボタンは1画面に1つ |
| 言葉で明快に | ボタンは起きることを動詞で書く（`Copy & Close 5 Tabs`）。意味を覚える必要のあるアイコンは使わず `Pinned` / `Current tab` と書く。別の場所へ移る操作には `…` を付ける |
| 見つけられる操作 | キー操作（`A`）だけだった全選択と、設定画面への入口をヘッダーに置く。`⌘A` など標準のキーは標準の意味で使う |
| フィードバック | 完了は操作した場所で伝える（`Copied`）。タブが閉じる場合は、それ自体を完了の合図とする |
| 寛容さ | 確認ダイアログで止めず、Chrome の標準機能で戻せることを設定画面に書く。失敗したらタブを残し、次にすることを伝える |
| システム設定の尊重 | システムフォント、`rem` の寸法、ダークモード、コントラスト・透明度・動きを減らす設定に従う |

- アクセントカラーは、白い文字とのコントラスト 4.5:1 を満たすよう標準の青より少し濃くする

## 6. 判断した点

- favicon は `tab.favIconUrl` をそのまま使い、取れなければ汎用アイコン（権限を増やさない）
- ショートカット設定は `tabs.create` で開く

## 7. 受け入れ確認

- `npm run build` した `dist/` を、`chrome://extensions` → デベロッパーモード →「パッケージ化されていない拡張機能を読み込む」で読み込み、spec §12 の7項目を手で確認する
- クリップボード失敗は `writeText` を一時的に reject させて確認する
