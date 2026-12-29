// Domain shown on Kiwanja Ndege report cards and used for the public
// report link / QR code. The choice is persisted in the existing
// school_profile.public_base_url column (Profile.publicBaseUrl), so no
// migration is needed: "" means "use the website you are currently on".

export const REPORT_DOMAIN_PRIMARY = "https://kiwanja.briantech.eu.cc";
export const REPORT_DOMAIN_ALTERNATIVE = "https://kiwanjandege.vercel.app";

export type ReportDomainId = "primary" | "alternative" | "current" | "custom";

export type ReportDomainOption = {
  id: ReportDomainId;
  label: string;
  description: string;
  /** Value saved to publicBaseUrl for this option (custom keeps the typed value). */
  value: string;
  /** Host shown on the report card for this option. */
  host: string;
};

export function normalizeReportDomain(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (!parsed.hostname.includes(".")) return "";
    // Only the origin is kept: report links are always origin + /?c=<code>,
    // so a saved /portal path can never send families into the signed-in app.
    return parsed.origin;
  } catch {
    return "";
  }
}

export function reportDomainHost(value: string, currentOrigin = ""): string {
  const normalized = normalizeReportDomain(value) || normalizeReportDomain(currentOrigin);
  if (!normalized) return "";
  try {
    return new URL(normalized).host;
  } catch {
    return "";
  }
}

export function reportDomainOptions(currentOrigin = ""): ReportDomainOption[] {
  const current = normalizeReportDomain(currentOrigin);
  return [
    {
      id: "primary",
      label: "Main domain",
      description: "Recommended — the school's main portal address.",
      value: REPORT_DOMAIN_PRIMARY,
      host: "kiwanja.briantech.eu.cc",
    },
    {
      id: "alternative",
      label: "Alternative domain",
      description: "The Vercel address, useful if the main domain is unreachable.",
      value: REPORT_DOMAIN_ALTERNATIVE,
      host: "kiwanjandege.vercel.app",
    },
    {
      id: "current",
      label: "Current website",
      description: "Use whichever address this portal is opened from.",
      value: "",
      host: current ? reportDomainHost(current) : "this website",
    },
    {
      id: "custom",
      label: "Custom domain",
      description: "Type another school domain you control.",
      value: "",
      host: "",
    },
  ];
}

export function reportDomainSelection(publicBaseUrl: string, currentOrigin = ""): ReportDomainId {
  const normalized = normalizeReportDomain(publicBaseUrl);
  if (!normalized) return "current";
  if (normalized === REPORT_DOMAIN_PRIMARY) return "primary";
  if (normalized === REPORT_DOMAIN_ALTERNATIVE) return "alternative";
  // A saved value equal to the site being used is still a deliberate fixed
  // choice, so keep it as custom rather than silently switching to "current".
  void currentOrigin;
  return "custom";
}

export function reportDomainValue(id: ReportDomainId, customValue = ""): string {
  if (id === "primary") return REPORT_DOMAIN_PRIMARY;
  if (id === "alternative") return REPORT_DOMAIN_ALTERNATIVE;
  if (id === "current") return "";
  return normalizeReportDomain(customValue);
}
