import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ReportSheet } from "@/components/school/report-sheet";
import { SchoolLogo } from "@/components/school/logo";
import { getPublicReport } from "@/lib/school/api";
import { QrParentFeedback } from "@/components/school/qr-parent-feedback";
import { PublicParentContact } from "@/components/school/public-parent-contact";

function LibraryStatusSection({ learnerName, books }: { learnerName: string; books: Array<{ id: string; bookTitle: string; referenceNo: string; subjectName: string; dateBorrowed: string; dueDate: string | null; dateReturned: string | null; status: string; returnCondition: string | null; returnNote: string }> }) {
  const owing = books.filter((book) => ["borrowed", "overdue", "lost", "damaged"].includes(book.status));
  return <section className={`mb-4 rounded-xl border-2 p-4 shadow-sm ${owing.length ? "border-rose-300 bg-rose-50" : "border-emerald-300 bg-emerald-50/70"}`} aria-labelledby="library-books-heading">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="library-books-heading" className="font-serif text-xl font-bold text-navy">Library account for {learnerName}</h2><p className="mt-1 text-sm text-muted">This is the learner&apos;s library history, including current borrowing and returned books.</p></div><strong className={`rounded-full px-3 py-2 text-sm ${owing.length ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>{owing.length ? `${owing.length} book(s) owing` : "All books returned"}</strong></div>
    {owing.length ? <p className="mt-3 rounded-lg border border-rose-300 bg-white/80 px-3 py-2 text-sm font-bold text-rose-800">Please return the book(s) shown as OWING or OVERDUE. Contact the library if a book is lost or damaged.</p> : null}
    <div className="mt-3 grid gap-2 sm:grid-cols-2">{books.map((book) => <article key={book.id} className={`rounded-lg border bg-white p-3 ${book.status === "returned" ? "border-emerald-200" : "border-rose-300"}`}><div className="flex justify-between gap-2"><strong>{book.bookTitle}</strong><span className={`rounded px-2 py-1 text-xs font-extrabold uppercase ${book.status === "returned" ? "bg-emerald-100 text-emerald-800" : book.status === "overdue" ? "bg-amber-100 text-amber-900" : "bg-rose-100 text-rose-800"}`}>{publicLibraryStatus(book.status)}</span></div><p className="mt-1 text-xs text-muted">{book.subjectName} · Reference <strong>{book.referenceNo}</strong></p><p className="text-xs text-muted">Borrowed {book.dateBorrowed}{book.dueDate ? ` · Due ${book.dueDate}` : ""}{book.dateReturned ? ` · Returned ${book.dateReturned}` : ""}</p>{book.returnCondition ? <p className="mt-1 text-xs font-semibold text-emerald-800">Return condition: {publicConditionLabel(book.returnCondition)}{book.returnNote ? ` · ${book.returnNote}` : ""}</p> : null}</article>)}</div>
  </section>;
}
function publicLibraryStatus(status: string) { return status === "returned" ? "RETURNED" : status === "overdue" ? "OVERDUE / OWING" : status === "borrowed" ? "OWING / PENDING" : status.replaceAll("_", " ").toUpperCase(); }
function publicConditionLabel(condition: string) { return ({ good: "Good", worn: "Worn but usable", cover_damaged: "Cover damaged", pages_damaged: "Pages damaged", writing: "Writing / markings", missing_parts: "Missing parts", not_inspected: "Not inspected" } as Record<string, string>)[condition] ?? condition; }

export function PublicReport({ code }: { code: string }) {
  const [state, setState] = useState<"loading" | "missing" | "blocked" | "error" | "ready">("loading");
  const [message, setMessage] = useState("");
  const [yearId, setYearId] = useState("");
  const [termId, setTermId] = useState("");
  const [options, setOptions] = useState<{ years: Array<{ id: string; name: string }>; terms: Array<{ id: string; name: string }> } | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof getPublicReport>>>(null);

  useEffect(() => {
    let live = true;
    getPublicReport({ data: { code, yearId: yearId || undefined, termId: termId || undefined } })
      .then((result) => {
        if (!live) return;
        setData(result);
        if (result) { setOptions({ years: result.reportPeriods?.years || [], terms: result.reportPeriods?.terms || [] }); }
        setState(result ? "ready" : "missing");
      })
      .catch((reason) => {
        if (live) {
          const serverMessage = reason instanceof Error ? reason.message : "";
          const locked = /currently locked/i.test(serverMessage);
          setMessage(locked ? "Public QR report links are currently locked by the school administrator. Ask the school office to unlock them before opening this link." : "This public report link is currently unavailable. Check the link or try again later.");
          setState(locked ? "blocked" : "error");
        }
      });
    return () => {
      live = false;
    };
  }, [code, yearId, termId]);

  if (state === "loading") {
    return (
      <main className="grid min-h-screen place-items-center bg-paper">
        <SchoolLogo className="size-20" />
      </main>
    );
  }
  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center bg-paper px-6 text-center">
        <div>
          <SchoolLogo className="mx-auto size-20" />
          <h1 className="mt-4 font-serif text-3xl text-navy">{state === "blocked" ? "Public reports are locked" : state === "error" ? "Public report unavailable" : "Report not found"}</h1>
          <p className="mt-2 text-sm text-muted">{message || "That code is not on the Kiwanja Ndege JSS roll."}</p>
          <Link to="/" search={{ c: undefined }} className="mt-4 inline-block text-sm font-semibold text-info">Back to sign in</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper px-4 py-6">
      <div className="mx-auto max-w-5xl">
        <p className="mb-3 text-center text-sm text-muted">
          Official result slip · {data.profile.termName} {data.profile.academicYear} · code {code}. This page is open. It does not list other learners.
        </p>
        <PublicParentContact code={code} learnerName={data.row.learner.fullName} />
        {data.library?.length ? <LibraryStatusSection learnerName={data.row.learner.fullName} books={data.library} /> : null}
        <section className="mb-4 rounded-xl border-2 border-info/30 bg-card p-4 shadow-sm" aria-labelledby="previous-reports-heading"><h2 id="previous-reports-heading" className="font-serif text-xl font-bold text-navy">Previous report cards</h2><p className="mt-1 text-sm text-muted">Select an academic year and term to view this learner’s earlier report card. The report updates automatically after each selection.</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold text-navy">Academic year<select aria-label="Select academic year for previous report card" className="mt-1 w-full rounded-md border-2 border-info/40 bg-white px-3 py-2 text-sm" value={yearId} onChange={(event) => setYearId(event.target.value)}><option value="">Current year</option>{options?.years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label><label className="text-sm font-semibold text-navy">Term<select aria-label="Select term for previous report card" className="mt-1 w-full rounded-md border-2 border-info/40 bg-white px-3 py-2 text-sm" value={termId} onChange={(event) => setTermId(event.target.value)}><option value="">Current term</option>{options?.terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label></div>{options?.years.length ? <p className="mt-2 text-xs font-semibold text-info">{options.years.length} academic year option(s) and {options.terms.length} term option(s) available.</p> : <p className="mt-2 text-xs text-muted">No archived report periods are available for this learner yet.</p>}</section>{data.profile.whatsappGroupEnabled && data.profile.whatsappGroupUrl ? <a className="mb-4 block rounded-xl border-2 border-[#128C7E] bg-[#25D366] px-4 py-4 text-center text-base font-extrabold text-white shadow-lg ring-2 ring-[#25D366]/30 transition hover:brightness-95" aria-label={data.profile.whatsappGroupLabel || `Tap to join ${data.profile.name} WhatsApp group`} href={data.profile.whatsappGroupUrl} target="_blank" rel="noreferrer"><span className="block text-xs uppercase tracking-widest text-white/90">School community</span><span className="mt-1 block">{data.profile.whatsappGroupLabel || `Tap to join ${data.profile.name} WhatsApp group`}</span></a> : null}<ReportSheet
          profile={data.profile}
          grade={data.grade}
          stream={data.stream}
          subjects={data.subjects}
          bands={data.bands}
          exams={data.exams}
          row={data.row}
          extras={data.extras}
          title={`${data.profile.termName} YEAR ${data.profile.academicYear} REPORT CARDS`.toUpperCase()}
        />
        <QrParentFeedback
          code={code}
          learnerName={data.row.learner.fullName}
          gradeName={data.grade.name}
          streamName={data.stream?.name ?? ""}
          settings={data.feedbackSettings}
          teachers={data.feedbackTeachers}
        />
      </div>
    </main>
  );
}
