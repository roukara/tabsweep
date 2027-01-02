<div align="center">
  <img src="public/icons/128.png" width="96" height="96" alt="">
  <h1>Tabsweep</h1>
  <p>開きっぱなしのタブを、URLとしてまとめてコピーして一掃するChrome拡張</p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/popup-dark.png">
  <img src="docs/images/popup-light.png" alt="Tabsweepのポップアップで選んだ5つのタブが、Markdownのリストとしてクリップボードにコピーされる">
</picture>

フィードから気になる記事を次々に開いて、気づけばタブが20個。Tabsweepは、そのタブをショートカット1つで一覧にし、選んだもののURLをコピーしてから閉じます。コピーしたリストは、メモに残したり、AIに渡して要約してもらったりできます。

## 特徴

- **選ぶ手間が少ない**: Xなど、登録したサイトのリンクから開いたタブは最初から選択済み
- **キーボードだけで完結**: 開く、選ぶ、コピーして閉じる、までマウスは不要
- **2つのコピー形式**: Markdownのリスト、またはURLのみ。同じURLは1つにまとめます
- **コピーできたときだけ閉じる**: コピーに失敗したらタブは残ります。閉じずにコピーだけする設定もあります
- **タブの一覧を外部に送らない**: ページの中身は読み取らず、設定はChromeの同期ストレージに保存します。通信は、faviconの画像を各サイトから読み込むときだけです

## インストール

ソースからビルドして読み込みます。Node.js 22.12以降が必要です。

```bash
git clone https://github.com/roukara/tabsweep.git
```

```bash
cd tabsweep
```

```bash
npm ci
```

```bash
npm run build
```

1. Chromeで `chrome://extensions` を開き、右上の「デベロッパー モード」をオンにする
2. 「パッケージ化されていない拡張機能を読み込む」を押し、`dist/` フォルダを選ぶ

## 使い方

1. `Alt+Shift+S`（Macは `⌥⇧S`）を押すか、ツールバーのアイコンをクリックする
2. コピーするタブを選ぶ
3. `Enter` を押すと、選んだタブのURLがコピーされ、タブが閉じる

一覧に出るのは、今のウィンドウのタブだけです。閉じたタブは `Ctrl+Shift+T`（Macは `⌘⇧T`）で戻せます。

### キーボード操作

| キー | 動作 |
|---|---|
| `↑` / `↓`（`k` / `j`） | 上下に移動 |
| `Home` / `End` | 先頭 / 末尾に移動 |
| `Space` | 選択を切り替え |
| `A` | すべて選択 / すべて解除 |
| `Ctrl+A`（Macは `⌘A`） | すべて選択 |
| `Enter` | コピーして閉じる |
| `Esc` | 何もせずに閉じる |

## 設定

ポップアップ右上のボタンから開けます。変更はその場で保存されます。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/options-dark.png">
  <img src="docs/images/options-light.png" width="600" alt="Tabsweepの設定画面。コピー形式、自動で選択するサイト、ショートカットを変更できる">
</picture>

| 項目 | 内容 | 初期値 |
|---|---|---|
| Copying | コピーする形式 | Markdown list |
| Close tabs after copying | コピーしたあとにタブを閉じるか | オン |
| Select Automatically | ここに登録したサイトのリンクから開いたタブを、最初から選択する（サブドメインも対象） | `x.com`, `twitter.com` |
| Keyboard Shortcut | Tabsweepを開くショートカット | `Alt+Shift+S` |

固定タブと表示中のタブは、自動では選択されません。アドレスバーから開いたタブや、元のタブをすでに閉じたタブも同様です。

## 権限

| 権限 | 用途 |
|---|---|
| `tabs` | タブのタイトルとURLを読む |
| `storage` | 設定を保存する |
| `clipboardWrite` | クリップボードに書き込む |

## 開発

Vite + TypeScriptで書かれています。実行時の依存パッケージはありません。

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバーを起動し、ダミーのタブでポップアップを表示する。`http://localhost:5173/` では設定画面と並べて確認できる |
| `npm run build` | 型チェックをして `dist/` に出力する |
| `npm test` | 単体テストを実行する |
| `npm run typecheck` | 型チェックだけを実行する |

画面や動作の詳しい仕様は [docs/spec.md](docs/spec.md) にあります。

## ライセンス

[MIT License](LICENSE)
