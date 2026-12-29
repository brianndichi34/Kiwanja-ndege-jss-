import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  normalizeCustomReportLink,
  reportLinkOptions,
  reportLinkPreview,
  reportLinkSelection,
  reportLinkValue,
  resolveReportLink,
} from "./report-link.ts";
import { reportLink } from "./model.ts";

test("available report-card links are full links, not just domains", () => {
  const options = reportLinkOptions("https://kiwanjandege.vercel.app");
  assert.deepEqual(options.map((o) => o.id), [
    "public-main",
    "public-alternative",
    "public-current",
    "portal-results-main",
    "portal-results-alternative",
    "portal-results-current",
    "custom",
  ]);
  assert.equal(options[0].preview, "https://kiwanja.briantech.eu.cc/?c=learner-code");
  assert.equal(options[1].preview, "https://kiwanjandege.vercel.app/?c=learner-code");
  assert.equal(options[2].preview, "https://kiwanjandege.vercel.app/?c=learner-code");
  assert.equal(options[3].preview, "https://kiwanja.briantech.eu.cc/portal?view=results");
  assert.equal(options[4].preview, "https://kiwanjandege.vercel.app/portal?view=results");
  assert.equal(options[5].preview, "https://kiwanjandege.vercel.app/portal?view=results");
});

test("selection is derived from the persisted value, including legacy domains", () => {
  assert.equal(reportLinkSelection("https://kiwanja.briantech.eu.cc"), "public-main");
  assert.equal(reportLinkSelection("https://kiwanjandege.vercel.app/"), "public-alternative");
  assert.equal(reportLinkSelection(""), "public-current");
  assert.equal(reportLinkSelection("https://kiwanja.briantech.eu.cc/portal?view=results"), "portal-results-main");
  assert.equal(reportLinkSelection("https://kiwanjandege.vercel.app/portal?view=results"), "portal-results-alternative");
  assert.equal(reportLinkSelection("/portal?view=results"), "portal-results-current");
  assert.equal(reportLinkSelection("https://school.example.co.ke"), "custom");
  assert.equal(reportLinkSelection("https://school.example.co.ke/report?c={code}"), "custom");
});

test("chosen link is saved and resolved exactly for report card, PDF, QR and copy", () => {
  const origin = "https://kiwanja.briantech.eu.cc";
  assert.equal(reportLink(reportLinkValue("public-main"), "ABC123", origin), "https://kiwanja.briantech.eu.cc/?c=abc123");
  assert.equal(reportLink(reportLinkValue("public-alternative"), "ABC123", origin), "https://kiwanjandege.vercel.app/?c=abc123");
  assert.equal(reportLink(reportLinkValue("public-current"), "ABC123", origin), "https://kiwanja.briantech.eu.cc/?c=abc123");
  assert.equal(reportLink(reportLinkValue("portal-results-main"), "ABC123", origin), "https://kiwanja.briantech.eu.cc/portal?view=results");
  assert.equal(reportLink(reportLinkValue("portal-results-alternative"), "ABC123", origin), "https://kiwanjandege.vercel.app/portal?view=results");
  assert.equal(reportLink(reportLinkValue("portal-results-current"), "ABC123", "https://kiwanjandege.vercel.app"), "https://kiwanjandege.vercel.app/portal?view=results");
});

test("custom full links keep their path and substitute the learner code", () => {
  assert.equal(
    reportLinkValue("custom", "school.example.co.ke/report?c={code}"),
    "https://school.example.co.ke/report?c={code}",
  );
  assert.equal(
    resolveReportLink("https://school.example.co.ke/report?c={code}", "ABC123"),
    "https://school.example.co.ke/report?c=abc123",
  );
  assert.equal(
    resolveReportLink("https://school.example.co.ke/report?c=old-code", "ABC123"),
    "https://school.example.co.ke/report?c=abc123",
  );
  assert.equal(
    resolveReportLink("https://school.example.co.ke/results", "ABC123"),
    "https://school.example.co.ke/results",
  );
  // Legacy custom domain still becomes that host's public learner link.
  assert.equal(resolveReportLink("https://school.example.co.ke", "ABC123"), "https://school.example.co.ke/?c=abc123");
  assert.equal(reportLinkPreview("custom", "school.example.co.ke/?c={code}"), "https://school.example.co.ke/?c=learner-code");
});

test("unsafe or accidental portal links cannot leak into report cards", () => {
  assert.equal(normalizeCustomReportLink("javascript:alert(1)"), "");
  assert.equal(normalizeCustomReportLink("https://user:pass@school.example.co.ke/?c={code}"), "");
  assert.equal(normalizeCustomReportLink("not a link"), "");
  // Only the intentionally selected results view is preserved; other legacy
  // /portal saves fall back to the public learner link.
  assert.equal(
    resolveReportLink("https://school.example.co.ke/portal?view=settings", "ABC123"),
    "https://school.example.co.ke/?c=abc123",
  );
});

test("settings framing is report-card link and selecting it opens the panel", () => {
  const settings = readFileSync(new URL("../../components/school/settings-view.tsx", import.meta.url), "utf8");
  assert.match(settings, /Report card link to appear/);
  assert.match(settings, /> Report card link<\/label>/);
  assert.match(settings, /aria-controls="report-link-panel"/);
  assert.match(settings, /event\.target\.checked \? openLinkPanel\(\)/);
  assert.doesNotMatch(settings, /Domain to appear on report card|Select domain|Custom domain/);
  const sheet = readFileSync(new URL("../../components/school/report-sheet.tsx", import.meta.url), "utf8");
  // Initial normal position: under the CAT note in the learner details beside
  // the QR code — not in the header under the motto, and only once.
  assert.equal(sheet.match(/<a href=\{link\}>\{link\}<\/a>/g)?.length, 1);
  assert.ok(sheet.indexOf("{profile.catNote}") < sheet.indexOf("<a href={link}>{link}</a>"));
  assert.doesNotMatch(sheet.slice(0, sheet.indexOf("</header>")), /<a href=\{link\}>/);
  const pdf = readFileSync(new URL("./pdf.ts", import.meta.url), "utf8");
  assert.match(pdf, /resolveReportLink\(profile\.publicBaseUrl, row\.learner\.publicCode/);
  // Initial normal PDF position: under the CAT note at x=34, y=79.5.
  assert.match(pdf, /doc\.text\(reportLinkText, 34, 79\.5\)/);
  assert.match(pdf, /doc\.link\(34, 75\.5, 150, 5, \{ url: reportLink \}\)/);
  assert.doesNotMatch(pdf, /headerLink/);
});
