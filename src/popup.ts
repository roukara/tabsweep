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
  status: "idle" | "copying" | "error";
  errorMessage?: string;
};

const state: PopupState = { rows: [], focusIndex: 0, status: "idle" };
let copyFormat: CopyFormat = "markdown";
let closeAfterCopy = true;

const $list = document.getElementById("list") as HTMLUListElement;
const $count = document.getElementById("count") as HTMLElement;
const $notice = document.getElementById("notice") as HTMLElement;
const $run = document.getElementById("run") as HTMLButtonElement;

const ICON_GLOBE =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M1.75 8h12.5M8 1.75c2 2.2 2 10.3 0 12.5M8 1.75c-2 2.2-2 10.3 0 12.5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
const ICON_PIN =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5h4l-.6 4 2.1 2.2H4.5l2.1-2.2zM8 8.7v4.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const ICON_ACTIVE =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="2.25" fill="currentColor"/></svg>';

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

    const title = document.createElement("span");
    title.className = "title";
    title.textContent = row.title || row.url;

    const meta = document.createElement("span");
    meta.className = "meta";
    if (row.pinned) meta.append(badge(ICON_PIN, "Pinned tab"));
    if (row.active) meta.append(badge(ICON_ACTIVE, "Active tab"));
    const domain = document.createElement("span");
    domain.className = "domain";
    domain.textContent = hostOf(row.url) || row.url;
    meta.append(domain);

    li.append(box, fav, title, meta);
    li.addEventListener("click", () => {
      state.focusIndex = i;
      toggle(i);
      $list.focus();
    });
    $list.append(li);
  });
}

function badge(svg: string, label: string): HTMLElement {
  const b = document.createElement("span");
  b.className = "badge";
  b.innerHTML = svg;
  b.title = label;
  const sr = document.createElement("span");
  sr.className = "sr";
  sr.textContent = label;
  b.append(sr);
  return b;
}

function checkedRows() {
  return state.rows.filter((r) => r.checked);
}

function render() {
  const n = checkedRows().length;
  const total = state.rows.length;
  $count.textContent = `${n} / ${total} selected`;

  state.rows.forEach((row, i) => {
    const li = $list.children[i] as HTMLElement;
    li.setAttribute("aria-selected", String(row.checked));
    li.classList.toggle("is-focused", i === state.focusIndex);
  });
  if (state.rows.length) {
    $list.setAttribute("aria-activedescendant", `row-${state.focusIndex}`);
  }

  $run.disabled = n === 0 || state.status === "copying";
  $run.textContent = n > 0 ? `Copy (${n})` : "Copy";

  if (state.status === "error") {
    $notice.textContent = state.errorMessage ?? "";
    $notice.className = "notice is-error";
  } else if (closeAfterCopy && n > 0 && n === total) {
    $notice.textContent = "All tabs will be closed, so this window will close too.";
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
  if (!row) return;
  row.checked = !row.checked;
  if (state.status === "error") state.status = "idle";
  render();
}

function toggleAll() {
  const all = state.rows.every((r) => r.checked);
  state.rows.forEach((r) => { r.checked = !all; });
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
  if (rows.length === 0 || state.status === "copying") return;
  state.status = "copying";
  render();

  const text = formatTabs(rows, copyFormat);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    state.status = "error";
    state.errorMessage = closeAfterCopy
      ? "Couldn't copy to the clipboard. No tabs were closed."
      : "Couldn't copy to the clipboard.";
    render();
    return;
  }
  if (closeAfterCopy) await removeTabs(rows.map((r) => r.id));
  window.close();
}

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // ボタンにフォーカスがあるときは、ボタン標準の Enter / Space に任せる
  if (e.target === $run && (e.key === "Enter" || e.key === " ")) return;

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

init();
