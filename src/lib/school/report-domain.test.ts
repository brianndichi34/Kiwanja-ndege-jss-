import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeReportDomain,
  reportDomainHost,
  reportDomainOptions,
  reportDomainSelection,
  reportDomainValue,
} from "./report-domain.ts";
import { reportLink } from "./model.ts";

test("available report-card domains are the Kiwanja main and alternative links", () => {
  const options = reportDomainOptions("https://kiwanjandege.vercel.app");
  assert.deepEqual(options.map((o) => o.id), ["primary", "alternative", "current", "custom"]);
  assert.equal(options[0].host, "kiwanja.briantech.eu.cc");
  assert.equal(options[1].host, "kiwanjandege.vercel.app");
  assert.equal(options[2].host, "kiwanjandege.vercel.app");
  assert.equal(options[2].value, "");
});

test("selection is derived from the persisted publicBaseUrl", () => {
  assert.equal(reportDomainSelection("https://kiwanja.briantech.eu.cc"), "primary");
  assert.equal(reportDomainSelection("https://kiwanjandege.vercel.app/"), "alternative");
  assert.equal(reportDomainSelection(""), "current");
  assert.equal(reportDomainSelection("https://school.example.co.ke"), "custom");
});

test("chosen domain is the value saved and used for report links", () => {
  assert.equal(reportDomainValue("primary"), "https://kiwanja.briantech.eu.cc");
  assert.equal(reportDomainValue("alternative"), "https://kiwanjandege.vercel.app");
  assert.equal(reportDomainValue("current"), "");
  assert.equal(reportDomainValue("custom", "school.example.co.ke/portal"), "https://school.example.co.ke");
  assert.equal(
    reportLink(reportDomainValue("alternative"), "ABC123", "https://kiwanja.briantech.eu.cc"),
    "https://kiwanjandege.vercel.app/?c=abc123",
  );
  assert.equal(reportLink(reportDomainValue("current"), "ABC123", "https://kiwanja.briantech.eu.cc"), "https://kiwanja.briantech.eu.cc/?c=abc123");
});

test("custom domains are normalised and unsafe values rejected", () => {
  assert.equal(normalizeReportDomain("kiwanja.briantech.eu.cc/portal?x=1"), "https://kiwanja.briantech.eu.cc");
  assert.equal(normalizeReportDomain("javascript:alert(1)"), "");
  assert.equal(normalizeReportDomain("not a domain"), "");
  assert.equal(reportDomainHost("", "https://kiwanjandege.vercel.app"), "kiwanjandege.vercel.app");
  assert.equal(reportDomainHost("https://kiwanja.briantech.eu.cc"), "kiwanja.briantech.eu.cc");
});
