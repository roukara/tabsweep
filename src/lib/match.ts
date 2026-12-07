// ドメインの整形と一致判定（spec §5.2, §7）

export function normalizeDomain(input: string | null | undefined): string {
  let s = String(input ?? "").trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  s = s.split(/[/?#]/)[0];
  s = s.replace(/^[^@]*@/, "").replace(/:\d+$/, "");
  return s.replace(/\.+$/, "");
}

export function hostOf(url: string | undefined): string {
  try {
    return new URL(url ?? "").hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isWebUrl(url: string | undefined): boolean {
  return /^https?:\/\//i.test(url ?? "");
}

export function hostMatches(host: string | undefined, domain: string | undefined): boolean {
  const h = String(host ?? "").toLowerCase();
  const d = String(domain ?? "").toLowerCase();
  if (!h || !d) return false;
  return h === d || h.endsWith("." + d);
}

export type AutoCheckTab = {
  pinned: boolean;
  active: boolean;
  url: string;
  openerTabId?: number;
};

export type AutoCheckContext = {
  /** 開いた元のタブのホスト名。解決できたときだけ入る */
  openerHost?: string;
  domains: string[];
};

/** §7.1 の判定 */
export function shouldAutoCheck(tab: AutoCheckTab, ctx: AutoCheckContext): boolean {
  if (tab.pinned) return false;
  if (tab.active) return false;
  if (!isWebUrl(tab.url)) return false;
  if (tab.openerTabId == null) return false;
  if (!ctx.openerHost) return false;
  return ctx.domains.some((d) => hostMatches(ctx.openerHost, d));
}
