import { loadSettings } from "./lib/settings";
import { hostOf, shouldAutoCheck } from "./lib/match";
import { formatTabs, type CopyFormat } from "./lib/format";

type TabRow = {
  id: number;
  index: number;
  title: string;
  url: string;
  favIconUrl?: string;
  pinned: boolean;
  active: boolean;
  openerHost?: string;
  checked: boolean;
};

type PopupState = {
  rows: TabRow[];
  focusIndex: number;
  status: "idle" | "copying" | "copied" | "error";
  errorMessage?: string;
};

const state: PopupState = { rows: [], focusIndex: 0, status: "idle" };
let copyFormat: CopyFormat = "markdown";
let closeAfterCopy = true;

/** タブを閉じない設定のとき、「Copied」を見せておく時間 */
const COPIED_MS = 700;

const $list = document.getElementById("list") as HTMLUListElement;
const $count = document.getElementById("count") as HTMLElement;
const $notice = document.getElementById("notice") as HTMLElement;
const $selectAll = document.getElementById("select-all") as HTMLButtonElement;
const $settings = document.getElementById("settings") as HTMLButtonElement;
const $run = document.getElementById("run") as HTMLButtonElement;

const ICON_GLOBE =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M1.75 8h12.5M8 1.75c2 2.2 2 10.3 0 12.5M8 1.75c-2 2.2-2 10.3 0 12.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';

async function resolveOpenerHost(
  tab: chrome.tabs.Tab,
  byId: Map<number | undefined, chrome.tabs.Tab>,
): Promise<string | undefined> {
  if (tab.openerTabId == null) return undefined;
  const opener = byId.get(tab.openerTabId);
  if (opener) return hostOf(opener.url);
  try {
    const t = await chrome.tabs.get(tab.openerTabId);
    return hostOf(t.url);
  } catch {
    return undefined;
  }
}

async function init() {
  // dev サーバーでのプレビュー時だけ chrome API のモックを入れる（build には含まれない）
  if (import.meta.env.DEV && !globalThis.chrome?.tabs) {
    await import("./dev/mock-chrome");
  }
  const [settings, tabs] = await Promise.all([
    loadSettings(),
    chrome.tabs.query({ currentWindow: true }),
  ]);
  copyFormat = settings.copyFormat;
  closeAfterCopy = settings.closeAfterCopy;
  tabs.sort((a, b) => a.index - b.index);
  const byId = new Map(tabs.map((t) => [t.id, t]));

  state.rows = await Promise.all(
    tabs.map(async (t): Promise<TabRow> => {
      const url = t.url || t.pendingUrl || "";
      const openerHost = await resolveOpenerHost(t, byId);
      return {
        id: t.id!,
        index: t.index,
        title: t.title || "",
        url,
        favIconUrl: t.favIconUrl,
        pinned: t.pinned,
        active: t.active,
        openerHost,
        checked: shouldAutoCheck(
          { pinned: t.pinned, active: t.active, url, openerTabId: t.openerTabId },
          { openerHost, domains: settings.autoCheckDomains },
        ),
      };
    }),
  );

  const firstChecked = state.rows.findIndex((r) => r.checked);
  state.focusIndex = firstChecked >= 0 ? firstChecked : 0;
  buildList();
  render();
  $list.focus();
  scrollFocused();
}

function buildList() {
  $list.textContent = "";
  state.rows.forEach((row, i) => {
    const li = document.createElement("li");
    li.id = `row-${i}`;
    li.className = "row";
    li.setAttribute("role", "option");

    const box = document.createElement("span");
    box.className = "box";
    box.setAttribute("aria-hidden", "true");

    const fav = document.createElement("span");
    fav.className = "fav";
    if (row.favIconUrl && !row.favIconUrl.startsWith("chrome://")) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = row.favIconUrl;
      img.addEventListener("error", () => { fav.innerHTML = ICON_GLOBE; }, { once: true });
      fav.append(img);
    } else {
      fav.innerHTML = ICON_GLOBE;
    }

    const text = document.createElement("span");
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = row.title || row.url;
    const detail = document.createElement("span");
    detail.className = "detail";
    // 固定・表示中は、覚える必要のあるアイコンではなく言葉で示す。
    // 長いドメインで省略されても残るように先に置く
    detail.textContent = [
      row.active && "Current tab",
      row.pinned && "Pinned",
      hostOf(row.url) || row.url,
    ].filter(Boolean).join(" · ");
    text.append(title, detail);

    li.append(box, fav, text);
    li.addEventListener("click", () => {
      state.focusIndex = i;
      toggle(i);
      $list.focus();
    });
    $list.append(li);
  });
}

/** 押すと何が起きるかを、そのままボタンの言葉にする */
function runLabel(rows: TabRow[]): string {
  if (state.status === "copied") return "Copied";
  if (closeAfterCopy) {
    const n = rows.length;
    return n === 0 ? "Copy & Close Tabs" : `Copy & Close ${n} ${n === 1 ? "Tab" : "Tabs"}`;
  }
  // 同じ URL は1つにまとめてコピーされるので、その件数を示す
  const n = new Set(rows.map((r) => r.url)).size;
  return n === 0 ? "Copy Links" : `Copy ${n} ${n === 1 ? "Link" : "Links"}`;
}

function checkedRows() {
  return state.rows.filter((r) => r.checked);
}

function render() {
  const checked = checkedRows();
  const n = checked.length;
  const total = state.rows.length;
  $count.textContent = `${n} of ${total} selected`;
  $selectAll.textContent = n === total ? "Deselect All" : "Select All";

  state.rows.forEach((row, i) => {
    const li = $list.children[i] as HTMLElement;
    li.setAttribute("aria-selected", String(row.checked));
    li.classList.toggle("is-focused", i === state.focusIndex);
  });
  if (state.rows.length) {
    $list.setAttribute("aria-activedescendant", `row-${state.focusIndex}`);
  }

  $run.disabled = n === 0 || state.status === "copying" || state.status === "copied";
  $run.classList.toggle("is-done", state.status === "copied");
  $run.textContent = runLabel(checked);

  if (state.status === "error") {
    $notice.textContent = state.errorMessage ?? "";
    $notice.className = "notice is-error";
  } else if (closeAfterCopy && n > 0 && n === total) {
    $notice.textContent = "This window will close too.";
    $notice.className = "notice";
  } else {
    $notice.textContent = "";
    $notice.className = "notice";
  }
}

function scrollFocused() {
  $list.children[state.focusIndex]?.scrollIntoView({ block: "nearest" });
}

function moveFocus(to: number) {
  if (!state.rows.length) return;
  state.focusIndex = Math.max(0, Math.min(state.rows.length - 1, to));
  render();
  scrollFocused();
}

function toggle(i: number) {
  const row = state.rows[i];
  if (!row || state.status === "copying" || state.status === "copied") return;
  row.checked = !row.checked;
  if (state.status === "error") state.status = "idle";
  render();
}

function toggleAll() {
  setAll(!state.rows.every((r) => r.checked));
}

function setAll(checked: boolean) {
  if (state.status === "copying" || state.status === "copied") return;
  state.rows.forEach((r) => { r.checked = checked; });
  if (state.status === "error") state.status = "idle";
  render();
}

async function removeTabs(ids: number[]) {
  try {
    await chrome.tabs.remove(ids);
  } catch {
    // すでに閉じられたタブが混ざっていると一括削除が失敗するので、1つずつ試す
    await Promise.allSettled(ids.map((id) => chrome.tabs.remove(id)));
  }
}

async function run() {
  const rows = checkedRows();
  if (rows.length === 0 || state.status === "copying" || state.status === "copied") return;
  state.status = "copying";
  render();

  const text = formatTabs(rows, copyFormat);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    state.status = "error";
    state.errorMessage = closeAfterCopy
      ? "Couldn’t copy. Your tabs are still open. Try again."
      : "Couldn’t copy. Try again.";
    render();
    return;
  }
  if (closeAfterCopy) {
    // タブが消えること自体が完了のフィードバックになる
    await removeTabs(rows.map((r) => r.id));
  } else {
    // 画面に何も変化がないので、閉じる前に完了を伝える
    state.status = "copied";
    render();
    await new Promise((resolve) => setTimeout(resolve, COPIED_MS));
  }
  window.close();
}

document.addEventListener("keydown", (e) => {
  // ⌘A / Ctrl+A は標準の「すべて選択」
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a") {
    setAll(true);
    e.preventDefault();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // ボタンにフォーカスがあるときは、ボタン標準の Enter / Space に任せる
  if (e.target instanceof HTMLButtonElement && (e.key === "Enter" || e.key === " ")) return;

  switch (e.key) {
    case "ArrowDown":
    case "j":
      moveFocus(state.focusIndex + 1);
      break;
    case "ArrowUp":
    case "k":
      moveFocus(state.focusIndex - 1);
      break;
    case "Home":
      moveFocus(0);
      break;
    case "End":
      moveFocus(state.rows.length - 1);
      break;
    case " ":
      toggle(state.focusIndex);
      break;
    case "a":
    case "A":
      toggleAll();
      break;
    case "Enter":
      run();
      break;
    default:
      return;
  }
  e.preventDefault();
});

$run.addEventListener("click", run);
$selectAll.addEventListener("click", (e) => {
  toggleAll();
  // マウスで押したあとは一覧に戻し、続けて Enter でコピーできるようにする
  if (e.detail > 0) $list.focus({ preventScroll: true });
});
$settings.addEventListener("click", () => chrome.runtime.openOptionsPage());

init();
