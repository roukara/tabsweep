// `npm run dev` で UI をプレビューするための chrome API のモック。
// popup.ts / options.ts が import.meta.env.DEV のときだけ読み込むので、build には含まれない。
// 設定は localStorage に保存するので、/options.html で変えた内容が /popup.html に反映される。

const STORAGE_KEY = "tabsweep:mock-sync";

type MockTab = Pick<chrome.tabs.Tab, "id" | "index" | "title" | "url" | "pinned" | "active"> & {
  openerTabId?: number;
  favIconUrl?: string;
};

// 外部に取りに行かないよう、favicon は色付きの丸で代用する
const fav = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="${color}"/></svg>`)}`;

let tabs: MockTab[] = [
  { id: 1, index: 0, title: "ホーム / X", url: "https://x.com/home", pinned: true, active: false, favIconUrl: fav("#111") },
  { id: 2, index: 1, title: "AIエージェントの設計原則と実装パターン", url: "https://zenn.dev/a/articles/agent-design", pinned: false, active: false, openerTabId: 1, favIconUrl: fav("#3ea8ff") },
  { id: 3, index: 2, title: "WebGPUで始める並列計算入門", url: "https://qiita.com/b/items/webgpu", pinned: false, active: false, openerTabId: 1, favIconUrl: fav("#55c500") },
  { id: 4, index: 3, title: "Gmail - 受信トレイ", url: "https://mail.google.com/mail/u/0/", pinned: false, active: true, favIconUrl: fav("#ea4335") },
  { id: 5, index: 4, title: "The state of CSS 2026", url: "https://web.dev/articles/state-of-css", pinned: false, active: false, openerTabId: 1, favIconUrl: fav("#1a73e8") },
  { id: 6, index: 5, title: "", url: "https://example.com/no-title", pinned: false, active: false },
  { id: 7, index: 6, title: "新しいタブ", url: "chrome://newtab/", pinned: false, active: false },
  { id: 8, index: 7, title: "Show HN: A tiny tab manager for people who never read later", url: "https://news.ycombinator.com/item?id=1", pinned: false, active: false, openerTabId: 1, favIconUrl: fav("#ff6600") },
  { id: 9, index: 8, title: "記事Aから開いた記事B", url: "https://example.org/b", pinned: false, active: false, openerTabId: 2 },
  { id: 10, index: 9, title: "mobile.x.com から開いた記事", url: "https://note.com/c/n/abc", pinned: false, active: false, openerTabId: 11 },
];
// id 11 は「別のウィンドウにある開いた元のタブ」（tabs.get でだけ取れる）
const otherWindowTabs: MockTab[] = [
  { id: 11, index: 0, title: "X", url: "https://mobile.x.com/home", pinned: false, active: true },
];

function readStore(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

const mock = {
  storage: {
    sync: {
      async get(defaults: Record<string, unknown>) {
        return { ...defaults, ...readStore() };
      },
      async set(items: Record<string, unknown>) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readStore(), ...items }));
      },
    },
  },
  tabs: {
    async query() {
      return tabs.map((t) => ({ ...t }));
    },
    async get(id: number) {
      const t = [...tabs, ...otherWindowTabs].find((x) => x.id === id);
      if (!t) throw new Error(`No tab with id: ${id}.`);
      return { ...t };
    },
    async remove(ids: number | number[]) {
      const list = Array.isArray(ids) ? ids : [ids];
      tabs = tabs.filter((t) => !list.includes(t.id!));
      console.info("[mock] tabs.remove", list);
    },
    async create(props: { url?: string }) {
      console.info("[mock] tabs.create", props.url);
    },
  },
  runtime: {
    async openOptionsPage() {
      console.info("[mock] runtime.openOptionsPage");
    },
  },
  commands: {
    async getAll() {
      return [{ name: "_execute_action", shortcut: "⌥⇧S" }];
    },
  },
};

(globalThis as unknown as { chrome: unknown }).chrome = mock;

// 実物のポップアップは window.close() で消えるが、通常のタブでは閉じられないので、
// 何がコピーされたかをコンソールに出して、状態をリロードで戻せるようにする
const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);
navigator.clipboard.writeText = async (text: string) => {
  await writeText(text);
  console.info("[mock] clipboard.writeText\n" + text);
};
window.close = () => {
  console.info("[mock] window.close — リロードで元に戻ります");
};

export {};
