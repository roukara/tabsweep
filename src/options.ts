import { loadSettings, saveSettings } from "./lib/settings";
import { normalizeDomain } from "./lib/match";
import type { CopyFormat } from "./lib/format";

const $domains = document.getElementById("domains") as HTMLUListElement;
const $form = document.getElementById("add-form") as HTMLFormElement;
const $input = document.getElementById("add-input") as HTMLInputElement;
const $hint = document.getElementById("add-hint") as HTMLElement;

let domains: string[] = [];

function renderDomains() {
  $domains.textContent = "";
  for (const d of domains) {
    const li = document.createElement("li");
    li.className = "item";
    const name = document.createElement("span");
    name.className = "text";
    name.textContent = d;
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "Remove";
    del.setAttribute("aria-label", `Remove ${d}`);
    del.addEventListener("click", async () => {
      domains = domains.filter((x) => x !== d);
      await saveSettings({ autoCheckDomains: domains });
      renderDomains();
      $input.focus();
    });
    li.append(name, del);
    $domains.append(li);
  }
}

function showHint(message: string) {
  $hint.textContent = message;
  $input.setAttribute("aria-invalid", String(message !== ""));
}

$form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = normalizeDomain($input.value);
  if (!d) {
    showHint("Enter a website, such as example.com.");
    $input.focus();
    return;
  }
  if (domains.includes(d)) {
    showHint(`${d} is already in the list.`);
    $input.focus();
    return;
  }
  domains = [...domains, d];
  await saveSettings({ autoCheckDomains: domains });
  $input.value = "";
  showHint("");
  renderDomains();
});

$input.addEventListener("input", () => { showHint(""); });

for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="format"]')) {
  radio.addEventListener("change", () => {
    if (radio.checked) saveSettings({ copyFormat: radio.value as CopyFormat });
  });
}

const $closeAfterCopy = document.getElementById("close-after-copy") as HTMLInputElement;
$closeAfterCopy.addEventListener("change", () => {
  saveSettings({ closeAfterCopy: $closeAfterCopy.checked });
});

document.getElementById("open-shortcuts")!.addEventListener("click", () => {
  chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
});

async function init() {
  if (import.meta.env.DEV && !globalThis.chrome?.storage) {
    await import("./dev/mock-chrome");
  }
  const settings = await loadSettings();
  domains = settings.autoCheckDomains;
  renderDomains();
  document.querySelector<HTMLInputElement>(
    `input[name="format"][value="${settings.copyFormat}"]`,
  )!.checked = true;
  $closeAfterCopy.checked = settings.closeAfterCopy;

  const commands = await chrome.commands.getAll();
  const action = commands.find((c) => c.name === "_execute_action");
  if (action?.shortcut) document.getElementById("shortcut")!.textContent = action.shortcut;
}

init();
