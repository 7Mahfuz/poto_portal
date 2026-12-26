/**
 * Google Drive / OneDrive / Dropbox share links. Only these hosts are accepted,
 * and the reachability check only ever requests these hosts (no open SSRF).
 */
export type CloudProvider = "google_drive" | "onedrive" | "dropbox";

export const PROVIDER_LABEL: Record<CloudProvider, string> = {
  google_drive: "Google Drive",
  onedrive: "OneDrive",
  dropbox: "Dropbox",
};

function providerForHost(host: string): CloudProvider | null {
  const h = host.toLowerCase();
  if (h === "drive.google.com" || h === "docs.google.com") return "google_drive";
  if (h === "onedrive.live.com" || h === "1drv.ms" || h === "1drv.live.com" || h.endsWith(".sharepoint.com")) return "onedrive";
  if (h === "dropbox.com" || h === "www.dropbox.com" || h === "db.tt") return "dropbox";
  return null;
}

const SIGN_IN_HOSTS = ["accounts.google.com", "login.live.com", "login.microsoftonline.com"];
const FOLLOW_HOSTS = ["onedrive.live.com", "1drv.ms", "1drv.live.com", "drive.google.com", "docs.google.com", "www.dropbox.com", "dropbox.com", "drive.usercontent.google.com"];

export function parseCloudLink(raw: string): { url: string; provider: CloudProvider } | { error: string } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { error: "That is not a valid link." };
  }
  if (u.protocol !== "https:") return { error: "Links must start with https://" };
  const provider = providerForHost(u.hostname);
  if (!provider) return { error: "Only Google Drive, OneDrive or Dropbox share links are accepted." };
  return { url: u.toString(), provider };
}

export type LinkCheck = "reachable" | "requires_sign_in" | "unreachable";

/** Best-effort public-access check: follows up to 5 redirects within the allowed hosts. */
export async function checkCloudLink(raw: string): Promise<LinkCheck> {
  let current = raw;
  for (let hop = 0; hop < 5; hop++) {
    let host: string;
    try {
      host = new URL(current).hostname.toLowerCase();
    } catch {
      return "unreachable";
    }
    if (SIGN_IN_HOSTS.includes(host) || current.includes("dropbox.com/login")) return "requires_sign_in";
    if (!providerForHost(host) && !FOLLOW_HOSTS.includes(host) && !host.endsWith(".sharepoint.com")) return "unreachable";
    try {
      const res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Potomac24PortalLinkCheck/1.0)" },
      });
      void res.body?.cancel();
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return "unreachable";
        current = new URL(loc, current).toString();
        continue;
      }
      if (res.status === 401 || res.status === 403) return "requires_sign_in";
      return res.ok ? "reachable" : "unreachable";
    } catch {
      return "unreachable";
    }
  }
  return "unreachable";
}
