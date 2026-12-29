// Report-card LINK shown on Kiwanja Ndege report cards and used for the
// QR code / copied link. This is deliberately a full link choice, not just
// a domain. The choice is persisted in the existing
// school_profile.public_base_url column (Profile.publicBaseUrl), so no
// migration is needed and old saved values keep working:
//   ""                         -> public learner link on the current website
//   "https://host"             -> public learner link on that host (legacy)
//   "https://host/portal?view=results" -> signed-in portal results link
//   "/portal?view=results"     -> portal results link on the current website
//   any other full URL         -> custom link; "{code}" or "?c=..." is
//                                 replaced with the learner's report code

export const REPORT_LINK_MAIN_ORIGIN = "https://kiwanja.briantech.eu.cc";
export const REPORT_LINK_ALTERNATIVE_ORIGIN = "https://kiwanjandege.vercel.app";
export const REPORT_LINK_PORTAL_RESULTS_PATH = "/portal?view=results";

export type ReportLinkId =
  | "public-main"
  | "public-alternative"
  | "public-current"
  | "portal-results-main"
  | "portal-results-alternative"
  | "portal-results-current"
  | "custom";

export type ReportLinkOption = {
  id: ReportLinkId;
  label: string;
  description: string;
  /** Value saved to publicBaseUrl for this option (custom keeps the typed link). */
  value: string;
  /** Full link preview, with "learner-code" where the learner code goes. */
  preview: string;
};

const CODE_PLACEHOLDER = "{code}";
const CODE_SENTINEL = "learner-code";

function parseHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.split(CODE_PLACEHOLDER).join(CODE_SENTINEL));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname.includes(".") && parsed.hostname !== "localhost") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Normalise a typed custom full link. Returns "" when it is not usable. */
export function normalizeCustomReportLink(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  if (raw === REPORT_LINK_PORTAL_RESULTS_PATH) return raw;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const parsed = parseHttpUrl(withScheme);
  if (!parsed) return "";
  // A bare origin is the legacy public-link form; keep it exactly as an
  // origin so previously saved custom domains round-trip unchanged.
  if ((parsed.pathname === "/" || parsed.pathname === "") && !parsed.search && !parsed.hash) {
    return parsed.origin;
  }
  return parsed.toString().split(CODE_SENTINEL).join(CODE_PLACEHOLDER);
}

function originOf(value: string): string {
  const parsed = parseHttpUrl(value.trim());
  return parsed ? parsed.origin : "";
}

/**
 * Resolve the saved report-card link choice to the exact link for one
 * learner. `origin` is the website the portal is currently opened from.
 */
export function resolveReportLink(savedValue: string, code: string, origin = ""): string {
  const safeCode = encodeURIComponent(code.trim().toLowerCase());
  const currentOrigin = originOf(origin);
  const raw = savedValue.trim();

  if (!raw) return `${currentOrigin}/?c=${safeCode}`;
  if (raw === REPORT_LINK_PORTAL_RESULTS_PATH) {
    return currentOrigin ? `${currentOrigin}${REPORT_LINK_PORTAL_RESULTS_PATH}` : REPORT_LINK_PORTAL_RESULTS_PATH;
  }
  if (raw.includes(CODE_PLACEHOLDER)) {
    const normalized = normalizeCustomReportLink(raw);
    if (normalized) return normalized.split(CODE_PLACEHOLDER).join(safeCode);
    return `${currentOrigin}/?c=${safeCode}`;
  }

  const parsed = parseHttpUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  if (!parsed) return `${currentOrigin}/?c=${safeCode}`;

  // Legacy saved origin/domain: public learner report link on that host.
  if ((parsed.pathname === "/" || parsed.pathname === "") && !parsed.search && !parsed.hash) {
    return `${parsed.origin}/?c=${safeCode}`;
  }
  // Intentionally selected signed-in portal results link: use it exactly.
  if (parsed.pathname === "/portal" && parsed.searchParams.get("view") === "results") {
    return `${parsed.origin}${REPORT_LINK_PORTAL_RESULTS_PATH}`;
  }
  // Accidental legacy /portal saves (any other view) must not send families
  // into the signed-in app; fall back to the public learner link.
  if (parsed.pathname === "/portal" || parsed.pathname === "/portal/") {
    return `${parsed.origin}/?c=${safeCode}`;
  }
  // Custom full link carrying a report code: swap in this learner's code.
  if (parsed.searchParams.has("c")) {
    parsed.searchParams.set("c", code.trim().toLowerCase());
    return parsed.toString();
  }
  // Any other custom full link is used exactly as saved.
  return parsed.toString();
}

export function reportLinkOptions(currentOrigin = ""): ReportLinkOption[] {
  const current = originOf(currentOrigin);
  const currentPreview = current || "https://this-website";
  const option = (
    id: ReportLinkId,
    label: string,
    description: string,
    value: string,
  ): ReportLinkOption => ({
    id,
    label,
    description,
    value,
    preview: resolveReportLink(value, CODE_SENTINEL, currentPreview),
  });
  return [
    option(
      "public-main",
      "Public learner report link — main website",
      "Opens this learner's report card directly, no sign-in. Recommended.",
      REPORT_LINK_MAIN_ORIGIN,
    ),
    option(
      "public-alternative",
      "Public learner report link — alternative website",
      "Same learner report link on the Vercel address, if the main website is unreachable.",
      REPORT_LINK_ALTERNATIVE_ORIGIN,
    ),
    option(
      "public-current",
      "Public learner report link — current website",
      "Learner report link on whichever address this portal is opened from.",
      "",
    ),
    option(
      "portal-results-main",
      "Portal results link — main website",
      "Opens the signed-in portal results page on the main website. Parents/learners must sign in.",
      `${REPORT_LINK_MAIN_ORIGIN}${REPORT_LINK_PORTAL_RESULTS_PATH}`,
    ),
    option(
      "portal-results-alternative",
      "Portal results link — alternative website",
      "Signed-in portal results page on the Vercel address. Parents/learners must sign in.",
      `${REPORT_LINK_ALTERNATIVE_ORIGIN}${REPORT_LINK_PORTAL_RESULTS_PATH}`,
    ),
    option(
      "portal-results-current",
      "Portal results link — current website",
      "Signed-in portal results page on whichever address this portal is opened from.",
      REPORT_LINK_PORTAL_RESULTS_PATH,
    ),
    {
      id: "custom",
      label: "Custom full link",
      description: "Type the exact full link. Use {code} where the learner report code should go.",
      value: "",
      preview: "",
    },
  ];
}

export function reportLinkSelection(savedValue: string): ReportLinkId {
  const raw = savedValue.trim();
  if (!raw) return "public-current";
  if (raw === REPORT_LINK_PORTAL_RESULTS_PATH) return "portal-results-current";
  const normalized = normalizeCustomReportLink(raw);
  if (normalized === REPORT_LINK_MAIN_ORIGIN) return "public-main";
  if (normalized === REPORT_LINK_ALTERNATIVE_ORIGIN) return "public-alternative";
  if (normalized === `${REPORT_LINK_MAIN_ORIGIN}${REPORT_LINK_PORTAL_RESULTS_PATH}`) return "portal-results-main";
  if (normalized === `${REPORT_LINK_ALTERNATIVE_ORIGIN}${REPORT_LINK_PORTAL_RESULTS_PATH}`) return "portal-results-alternative";
  return "custom";
}

export function reportLinkValue(id: ReportLinkId, customValue = ""): string {
  const option = reportLinkOptions().find((item) => item.id === id);
  if (!option) return "";
  if (id === "custom") return normalizeCustomReportLink(customValue);
  return option.value;
}

/** Full preview of the currently chosen link, as it will appear. */
export function reportLinkPreview(id: ReportLinkId, customValue = "", currentOrigin = ""): string {
  if (id === "custom") {
    const normalized = normalizeCustomReportLink(customValue);
    return normalized ? resolveReportLink(normalized, CODE_SENTINEL, currentOrigin) : "";
  }
  return reportLinkOptions(currentOrigin).find((item) => item.id === id)?.preview ?? "";
}
