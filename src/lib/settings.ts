// 設定の初期値と読み書き（spec §8.1）

import type { CopyFormat } from "./format";

export type Settings = {
  autoCheckDomains: string[];
  copyFormat: CopyFormat;
  /** コピーしたあとにタブを閉じるか。初期値: true */
  closeAfterCopy: boolean;
  schemaVersion: 1;
};

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  autoCheckDomains: ["x.com", "twitter.com"],
  copyFormat: "markdown",
  closeAfterCopy: true,
  schemaVersion: 1,
});

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get({ ...DEFAULT_SETTINGS });
  return {
    autoCheckDomains: Array.isArray(stored.autoCheckDomains)
      ? (stored.autoCheckDomains as string[])
      : [...DEFAULT_SETTINGS.autoCheckDomains],
    copyFormat: stored.copyFormat === "url" ? "url" : "markdown",
    closeAfterCopy: stored.closeAfterCopy !== false,
    schemaVersion: 1,
  };
}

export function saveSettings(patch: Partial<Omit<Settings, "schemaVersion">>): Promise<void> {
  return chrome.storage.sync.set({ ...patch, schemaVersion: 1 });
}
