# Tabsweep 仕様書

> 開きっぱなしのタブを、URLとしてまとめてコピーして一掃するChrome拡張

- バージョン: 0.1（初版仕様）
- 対象: Google Chrome（Manifest V3）
- 作成日: 2026-12-07
- 更新日: 2026-12-31（UIのリデザインに合わせて改訂）

---

## 1. 名前

**Tabsweep**（タブスウィープ）

- 「sweep＝掃き集めて片付ける」で、*集める*と*閉じる*の2つの動作を一語で表せる
- 短く、ツールバーやショートカット一覧の中でも覚えやすい
- Chrome Web Storeで公開するなら、同名の拡張がないか事前に確認する（予備案: **Tabsweeper** / **Sweep Tabs**）

---

## 2. 背景と目的

### 課題
- Xなどのフィードから cmd+click で記事を開くと、気づけば20個くらいタブが溜まる
- 「あとで読む」系サービスにストックしても、結局読まない
- 右クリックでリンクをコピーする、拡張で1件ずつ保存する、といった操作は手数が多い

### 解決の方針
- **cmd+click で開くこと自体をストックとみなす**（新しい操作を増やさない）
- ホットキー1つで一覧を出し、選んだタブのURLをまとめてクリップボードへコピーし、同時にタブを閉じる（閉じるかどうかは設定で選べる）
- コピーしたURLはAIに渡して要約や新聞（HTML）にしてもらう。読む負担はAIに任せる

### 対象外（v0.1）
- AIへの自動送信、要約の生成
- 記事本文の抜き出し
- 複数ウィンドウをまたいだ操作

---

## 3. ユーザーフロー

```
[ホットキー押下]
      ↓
[ポップアップ表示] 今のウィンドウのタブ一覧。設定したサイトから開かれたタブは最初からチェック済み
      ↓
[キーボードでチェックを調整]（↑↓で移動 / Spaceで切り替え）
      ↓
[Enter]
      ↓
[クリップボードにコピー] → [チェックしたタブを閉じる（設定がオンのとき）] → [ポップアップを閉じる]
```

確認ダイアログは出さず、即座に閉じる。誤って閉じたタブはChrome標準の cmd+shift+T や履歴メニューで戻せる（設定画面にも書いておく）。
「コピーしたタブを閉じる」を設定でオフにすると、コピーだけしてタブは残す。

---

## 4. 機能要件

### F1. ホットキーでポップアップを開く
- `commands` の `_execute_action` でポップアップを開く
- 初期値: `Alt+Shift+S`（Mac: `Option+Shift+S`）
- ユーザーは `chrome://extensions/shortcuts` で変更できる
- ツールバーのアイコンをクリックしても同じポップアップが開く

### F2. タブ一覧の表示
- 対象: **ポップアップを開いたウィンドウのタブだけ**（`chrome.tabs.query({ currentWindow: true })`）
- 並び順: タブバーと同じ順（`index` の昇順）
- 各行に表示するもの:
  - チェックボックス
  - favicon（なければ汎用アイコン）
  - タイトル（1行、はみ出した部分は省略）
  - ドメイン（タイトルの下に、グレーの小さな文字）
- 固定タブは `Pinned`、アクティブなタブ（ポップアップを開いたときに表示していたタブ）は `Current tab` と、ドメインの前に言葉で示す
- ヘッダーに選択件数（`5 of 18 selected`）、`Select All` / `Deselect All`、設定画面を開くボタンを置く

### F3. 初期チェック（設定で決められる）
- 設定画面で**「このサイトから開かれたタブを最初からチェックする」ドメインのリスト**を登録できる
- 判定の詳細は §7 を参照
- 初期値のリスト: `x.com`, `twitter.com`

### F4. キーボード操作
- ポップアップを開いた直後から、一覧にフォーカスが当たった状態にする（マウスなしで操作できる）
- `Select All` をマウスで押したあとは一覧にフォーカスを戻し、続けて `Enter` でコピーできるようにする
- キー割り当ては §6 を参照

### F5. コピーする（設定によりタブを閉じる）
1. チェックしたタブを、タブバーの順で並べて文字列にする（形式は F6）
2. `navigator.clipboard.writeText()` でクリップボードに書き込む
3. **書き込みが成功し、かつ設定 `closeAfterCopy` がオンのときだけ** `chrome.tabs.remove(チェックしたタブのID)` を実行する
4. `window.close()` でポップアップを閉じる（設定がオフでも閉じる）。オフのときは画面に変化がないので、閉じる前にボタンを0.7秒だけ `Copied` にして完了を伝える

- 1件もチェックしていないときは何もしない（Enterを押しても反応しない。ボタンも無効表示）
- `chrome.tabs.remove(ids)` がまとめて失敗したとき（すでに閉じられたタブが混ざっている等）は、1つずつ閉じ直して失敗は無視する
- コピーの処理中と `Copied` の表示中は、選択の変更ともう一度のコピーを受け付けない
- クリップボードへの書き込みに失敗したらタブは閉じず、ポップアップ内にエラーを表示して、もう一度試せる状態に戻す
  - タブを閉じる設定: `Couldn’t copy. Your tabs are still open. Try again.`
  - 閉じない設定: `Couldn’t copy. Try again.`

### F6. コピーする形式
設定画面で選べる。

| 形式 | 出力例 |
|---|---|
| **Markdownリスト**（初期値） | `- [記事タイトル](https://example.com/a)` |
| URLのみ | `https://example.com/a` |

- 1タブ1行、改行は `\n`
- 同じURLが複数あれば1つにまとめる（URLが完全一致するものを重複とみなす）

### F7. 設定画面（options page）
- ポップアップのヘッダーにあるボタンから開ける（`chrome.runtime.openOptionsPage()`）
- コピーする形式（Markdownリスト / URLのみ）
- コピーしたタブを閉じるかどうか（初期値: 閉じる）
- 初期チェックするドメインのリスト（追加、削除）
- 現在のショートカットの表示（`chrome.commands.getAll()`）と、変更画面を開くボタン。`chrome://extensions/shortcuts` は `<a>` では開けないため `chrome.tabs.create` で開く
- 保存先は `chrome.storage.sync`（同じGoogleアカウントの端末間で同期される）

---

## 5. 画面設計

- UIのラベルはすべて英語にする。この仕様書の「チェック」は、UIでは `Select` / `selected` と書く
- デザインは Human Interface Guidelines の考え方に従う

**ポップアップと設定画面に共通すること**

- 色は役割で定義し（`tokens.css`）、システムのダークモード設定に合わせて切り替える（`prefers-color-scheme`）
- アクセントカラーは「選択中」と「操作できるもの」だけに使う。文字と背景のコントラストは 4.5:1 以上にする
- フォントはシステムフォント。文字と部品の寸法は `rem` で決める
- コントラストを上げる、透明度を下げる、動きを減らす設定（`prefers-contrast` / `prefers-reduced-transparency` / `prefers-reduced-motion`）に従う。前の2つでは、ガラスを不透明な面に置き換える

### 5.1 ポップアップ

```
┌──────────────────────────────────────────┐
│ Select Tabs to Copy     (Select All  ⚙︎) │  ← 浮いたガラスの部品
│ 5 of 18 selected                         │
│ ☐ ⚫ ホーム / X                          │
│      Pinned · x.com                      │
│ ☑ 🔵 AIエージェントの設計原則と実装…     │
│      zenn.dev                            │
│ ☐ 🔴 Gmail - 受信トレイ                  │
│      Current tab · mail.google.com       │
│   …                                      │
│                  ( Copy & Close 5 Tabs ) │  ← 色付きのガラス
└──────────────────────────────────────────┘
```

- 幅: 400px、高さ: 最大560px。一覧は上下に浮いた操作部品の下をくぐってスクロールする
- 一覧は不透明な面に置き、ガラス（半透明の素材）は浮いた操作部品だけに使う。色付きのガラスはコピーボタンだけにする
- 見出しと注意・エラーの後ろだけ一覧を溶かし、文字が行と重ならないようにする
- 見出しはアプリ名ではなく、ここですること（`Select Tabs to Copy`）を書く
- フォーカスしている行は背景色で強調し、スクロール位置もフォーカスに合わせる
- タイトルは表示中のタブのもの（タブ側の言語のまま）。未選択の行も薄くしない（無効に見えるため）
- フッターにキー操作のヒントは出さない。ボタンの左に出すのは、全タブを選んだときの注意（`This window will close too.`）とエラーだけ
- コピーボタンは、押すと起きることをそのまま書く。タブを閉じる設定なら `Copy & Close n Tabs`、閉じない設定なら `Copy n Links`（重複を除いた件数）。0件のときは件数を省き、押せない状態にする。1件のときは単数形（`Tab` / `Link`）にする

### 5.2 設定画面

```
Tabsweep Settings

Copying
  (●) Markdown list   - [Title](https://example.com)
  ( ) URLs only       https://example.com
  Close tabs after copying                 [ON]
  You can reopen a closed tab from Chrome’s History menu.

Select Automatically
  Tabs you open from links on these sites are already
  selected when you open Tabsweep.
  x.com                                [Remove]
  twitter.com                          [Remove]
  [ example.com                      ] [Add]

Keyboard Shortcut
  Open Tabsweep                 ⌥⇧S  [Change…]
```

- 関連する項目をグループにまとめた、macOS のシステム設定と同じ形のフォームにする。コンテンツ層なのでガラスは使わない
- ドメインは入力時に整える: 前後の空白、`https://`、パス、末尾の `/` を取り除いて小文字にする
- 空の入力や、登録済みのドメインは追加せず、入力欄の下に理由を出して、入力欄にフォーカスを戻す
  - 空の入力: `Enter a website, such as example.com.`
  - 登録済み: `x.com is already in the list.`
- ショートカットが未設定のときは `Not set` と表示する
- 変更はその場で保存する（保存ボタンは置かない）

---

## 6. キーボード操作

| キー | 動作 |
|---|---|
| `↑` / `↓`（`k` / `j`） | フォーカスを上下に移動 |
| `Space` | フォーカス中のタブのチェックを切り替え |
| `A` | 全部チェック済みなら全解除、そうでなければ全部チェック |
| `⌘A` / `Ctrl+A` | 全部チェック |
| `Enter` | コピーする（設定がオンならタブも閉じる） |
| `Esc` | 何もせずポップアップを閉じる（ブラウザ標準の動作） |
| `Home` / `End` | 先頭 / 末尾へ移動 |

- `⌘A` / `Ctrl+A` 以外は、cmd / ctrl / alt を押しながらの入力を無視する（Chromeのショートカットとぶつけないため）
- ボタンにフォーカスがあるときの `Enter` / `Space` は、ボタン標準の動作に任せる
- 実装はリスト全体を1つのフォーカス対象（`role="listbox"` + `aria-multiselectable="true"`）にし、各行は `role="option"` と `aria-selected` で表す。フォーカス中の行は `aria-activedescendant` で示す
- 行をクリックすると、その行のチェックを切り替えてフォーカスもそこへ移す

---

## 7. 初期チェックの判定

### 7.1 判定の手順
各タブについて、次の順に判定する。

1. **固定タブ** → チェックしない
2. **アクティブなタブ**（ポップアップを開いたときに見ていたタブ）→ チェックしない
3. `chrome://` など http / https 以外のページ → チェックしない
4. `openerTabId` がない → チェックしない
5. `openerTabId` が指すタブが見つからない（すでに閉じている等。別のウィンドウにあるものは §7.3 のとおり取りに行く）→ チェックしない
6. 開いた元のタブのホスト名が、設定のドメインリストに**一致**する → **チェックする**
7. それ以外 → チェックしない

### 7.2 ドメインの一致ルール
- ホスト名が設定値と完全に一致する、または `.設定値` で終わる場合に一致とみなす
  - `x.com` は `x.com` と `mobile.x.com` に一致し、`max.com` には一致しない
- 比較は小文字にそろえて行う

### 7.3 注意点
- `openerTabId` は「リンクからタブを開いた」ときに付く。アドレスバーから開いたタブや、セッションの復元で戻したタブには付かない
- 判定は直接の親だけを見る（X → 記事A → 記事Aから開いた記事B の場合、Bは「記事Aから開かれた」と判定される）
- 開いた元のタブが別のウィンドウに移動していた場合は、`chrome.tabs.get(openerTabId)` で取りに行く。取れなければ手順5の扱いにする
- 実装の最初に、cmd+click で開いたタブに `openerTabId` が付くことを実機で確認する

---

## 8. データモデル

### 8.1 設定（`chrome.storage.sync`）

```ts
type Settings = {
  autoCheckDomains: string[];        // 例: ["x.com", "twitter.com"]
  copyFormat: "markdown" | "url";    // 初期値: "markdown"
  closeAfterCopy: boolean;           // 初期値: true
  schemaVersion: 1;
};
```

### 8.2 ポップアップ内の状態（メモリ上のみ）

```ts
type TabRow = {
  id: number;
  index: number;
  title: string;
  url: string;
  favIconUrl?: string;
  pinned: boolean;
  active: boolean;
  openerHost?: string;   // 判定に使った開いた元のタブのホスト名
  checked: boolean;
};

type PopupState = {
  rows: TabRow[];
  focusIndex: number;
  status: "idle" | "copying" | "copied" | "error";
  errorMessage?: string;
};
```

---

## 9. 処理の流れ

### 9.1 ポップアップを開いたとき

```
popup.ts 読み込み
  ├─ chrome.storage.sync.get(Settings)       ┐ 並列
  └─ chrome.tabs.query({currentWindow:true}) ┘
        ↓
  開いた元のタブのホスト名を解決（同じウィンドウのタブから引く。なければ chrome.tabs.get）
        ↓
  §7 の手順で初期チェックを決める
        ↓
  描画 → 一覧にフォーカス → focusIndex = 最初にチェックされている行（なければ0）
```

### 9.2 Enter / ボタンを押したとき

```
チェック済みが0件 → 何もしない
        ↓
status = "copying"（二重に実行されないようにする）
        ↓
文字列を作る（形式は F6、重複を除き、index の順）
        ↓
clipboard.writeText
   ├─ 失敗 → status="error"、メッセージを表示、タブは閉じない
   └─ 成功
        ├─ closeAfterCopy がオン → chrome.tabs.remove(ids) ──────────────┐
        └─ closeAfterCopy がオフ → status="copied"、「Copied」を0.7秒表示 ┤
                                                                         ↓
                                                                  window.close()
```

---

## 10. 権限と技術構成

### 10.1 manifest.json（要点）

```json
{
  "manifest_version": 3,
  "name": "Tabsweep",
  "description": "Copy the URLs of your open tabs in one go, then close them.",
  "version": "0.1.0",
  "action": { "default_popup": "popup.html", "default_title": "Tabsweep" },
  "options_ui": { "page": "options.html", "open_in_tab": true },
  "permissions": ["tabs", "storage", "clipboardWrite"],
  "commands": {
    "_execute_action": {
      "suggested_key": { "default": "Alt+Shift+S", "mac": "Alt+Shift+S" },
      "description": "Open Tabsweep"
    }
  },
  "icons": { "16": "icons/16.png", "48": "icons/48.png", "128": "icons/128.png" }
}
```

| 権限 | 理由 |
|---|---|
| `tabs` | タブのURLとタイトルを読むため |
| `storage` | 設定を保存するため |
| `clipboardWrite` | ポップアップからクリップボードに確実に書き込むため |

- `host_permissions` は**要求しない**（ページの中身には触れない）
- タブの一覧や設定を外部に送らない。データは端末とChromeの同期の外に出ない
- 通信は、一覧に出すfaviconの画像を各サイトのURL（`favIconUrl`）から読み込むときだけ発生する
- service worker（background）は**使わない**。ポップアップと設定画面だけで完結する

### 10.2 ファイル構成

Vite + TypeScript で開発し、build した `dist/` を Chrome に読み込む。CRXJS は使わず、素の Vite で複数の HTML を build する。

```
tabsweep/
├─ public/               # そのまま dist/ にコピーされる
│  ├─ manifest.json
│  └─ icons/
├─ src/                  # Vite の root
│  ├─ index.html         # dev 専用のプレビュー画面（build には含めない）
│  ├─ tokens.css         # 共通の色・フォント・ボタン
│  ├─ popup.html / popup.css
│  ├─ popup.ts           # 一覧の描画、キー操作、コピーと閉じる処理
│  ├─ options.html / options.css
│  ├─ options.ts         # ドメインリスト、形式、閉じるかどうかの設定
│  ├─ lib/
│  │  ├─ settings.ts     # 初期値、読み込み、保存
│  │  ├─ match.ts        # ドメインの整形、一致判定（§7）
│  │  ├─ format.ts       # Markdown / URL への変換、重複の除去
│  │  └─ *.test.ts       # vitest
│  └─ dev/
│     └─ mock-chrome.ts  # dev 用の chrome API モック
├─ vite.config.ts
└─ dist/                 # build の出力。これを Chrome に読み込む
```

| コマンド | 内容 |
|---|---|
| `npm run dev` | `http://localhost:5173/` でポップアップと設定画面を並べてプレビュー |
| `npm run build` | 型チェック → `dist/` に出力 |
| `npm test` | `lib/` の単体テスト |

- 読み込み方: `chrome://extensions` でデベロッパーモードをオンにし、「パッケージ化されていない拡張機能を読み込む」で `dist/` を選ぶ
- dev では `import.meta.env.DEV` のときだけ chrome API のモック（ダミーのタブ、設定は localStorage）を読み込む。build には含まれない
- `lib/` の関数は副作用のない純粋な関数にして、単体テストを書けるようにする

---

## 11. エッジケース

| ケース | 動作 |
|---|---|
| タブが1つしかない | 一覧に1件表示。そのタブもチェックすれば閉じられる（閉じるとウィンドウごと閉じる） |
| ウィンドウ内の全タブをチェックした | そのまま実行する。設定でタブを閉じる場合だけ、ウィンドウが閉じることをフッターに小さく注意を出す |
| `chrome://`、`about:blank` などの内部ページ | 一覧には出すが、初期チェックの対象にはしない。favicon は汎用アイコンにする |
| タイトルが空 | URLをタイトルの代わりに表示する。Markdownでも `[URL](URL)` にする |
| Markdown用にタイトルを整形 | `[` `]` をエスケープし、改行は空白に置き換える |
| ポップアップを開いている間にタブが増えたり減ったりした | v0.1では追従しない。閉じようとしたタブがすでにない場合は、エラーにせず無視する |
| ドメインリストが空 | 初期チェックはすべて外れた状態になる |
| シークレットウィンドウ | 拡張がシークレットで許可されている場合だけ動く。特別な扱いはしない |

---

## 12. 受け入れ基準（v0.1）

- [ ] ホットキーでポップアップが開き、マウスを使わずに最後まで操作できる
- [ ] Xのタブから cmd+click で開いたタブだけが、最初からチェックされている
- [ ] 設定画面でドメインを追加・削除すると、次にポップアップを開いたときに反映される
- [ ] Enterで、チェックしたタブがタブバーの順でクリップボードに入り、それらのタブとポップアップが閉じる
- [ ] 設定で「Close tabs after copying」をオフにすると、コピーだけしてタブは閉じず、ポップアップが閉じる前に `Copied` と表示される
- [ ] クリップボードへの書き込みに失敗したとき、タブは1つも閉じない
- [ ] 固定タブとアクティブなタブは、最初からチェックされることはない
- [ ] 他のウィンドウのタブは一覧に出ない
- [ ] コピーボタンのラベルが、設定（閉じる / 閉じない）と選択件数に合っている
- [ ] ポップアップのボタンから設定画面が開く
- [ ] タブが多くてスクロールするときも、キーボードで選んだ行が操作部品の下に隠れない
- [ ] ライトとダーク、コントラストを上げる・透明度を下げる設定のどれでも、文字が読める

---

## 13. 今後の拡張（v0.2以降の候補）

- **本文の抜き出し:** コピー時に各タブの本文をReadabilityで取り出して一緒に渡す（AIがURLを読み込めない問題への対策。`scripting` 権限と `host_permissions` が必要になる）
- **プロンプトのテンプレート:** 先頭に「以下を要約して新聞HTMLにして」などを自動で付ける
- **絞り込み:** 文字を入力して一覧を絞る（`/` でフォーカス）
- **全ウィンドウ表示**への切り替え
- **履歴:** 最近コピーした内容を数回分残しておく
