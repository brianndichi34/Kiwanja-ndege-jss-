import { useEffect, useMemo, useRef, useState } from "react";
import type { Gate } from "@/components/school/gate";
import { btnClass, btnGhost, errText, inputClass } from "@/components/school/gate";
import { listNotificationRecipients, listNotifications, markNotificationsRead, sendNotification } from "@/lib/school/api";

type Recipient = { id: string; fullName: string; email: string; role: string };
type NotificationRow = { id: string; title: string; body: string; createdAt: string; readAt: string | null; isRead: boolean; senderId: string | null; senderName: string; messageKind: string; deliveryMode: string };

type Delivery = "portal" | "email" | "both";

export function NotificationsView({ ws, flash }: Gate) {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [target, setTarget] = useState("all_staff");
  const [personId, setPersonId] = useState("");
  const [delivery, setDelivery] = useState<Delivery>("portal");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const composeRef = useRef<HTMLFormElement>(null);
  const replyRef = useRef<HTMLElement>(null);
  const [replyingTo, setReplyingTo] = useState<NotificationRow | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replyDelivery, setReplyDelivery] = useState<Delivery>("portal");
  const canSend = ["teacher", "admin", "super_admin"].includes(ws.me.role);

  const unread = useMemo(() => rows.filter((row) => !row.isRead).length, [rows]);
  const selectedPerson = recipients.find((person) => person.id === personId);

  async function load() {
    try {
      const [messages, people] = await Promise.all([listNotifications(), listNotificationRecipients()]);
      setRows(messages as NotificationRow[]);
      setRecipients(people as Recipient[]);
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [ws.me.id]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    try {
      const result = await sendNotification({ data: { title, body, delivery, toUser: target === "person" ? personId : undefined, toRole: target === "person" ? undefined : target } });
      setTitle(""); setBody(""); setPersonId("");
      flash(`${result.portalRecipients} portal recipient${result.portalRecipients === 1 ? "" : "s"}${result.emailRequested ? ` · ${result.emailSent} email${result.emailSent === 1 ? "" : "s"} sent${result.emailFailed ? ` · ${result.emailFailed} failed` : ""}` : ""}.`);
      await load();
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    try {
      await markNotificationsRead({ data: { all: true } });
      setRows((current) => current.map((row) => ({ ...row, isRead: true, readAt: new Date().toISOString() })));
    } catch (error) { flash(errText(error), true); }
  }

  async function markOneRead(row: NotificationRow) {
    if (row.isRead) return;
    try {
      await markNotificationsRead({ data: { ids: [row.id] } });
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, isRead: true, readAt: new Date().toISOString() } : item));
    } catch (error) { flash(errText(error), true); }
  }

  function replyTo(row: NotificationRow) {
    if (!row.senderId) return;
    setReplyingTo(row);
    setReplyBody("");
    setReplyDelivery("portal");
  }

  useEffect(() => {
    if (replyingTo) replyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [replyingTo]);

  async function sendReply(event: React.FormEvent) {
    event.preventDefault();
    if (!replyingTo?.senderId || !replyBody.trim()) return;
    setBusy(true);
    try {
      const replyTitle = replyingTo.title.toLowerCase().startsWith("re:") ? replyingTo.title : `Re: ${replyingTo.title}`;
      const result = await sendNotification({ data: { title: replyTitle, body: replyBody, delivery: replyDelivery, toUser: replyingTo.senderId } });
      setReplyBody("");
      setReplyingTo(null);
      flash(`${result.portalRecipients} portal recipient${result.portalRecipients === 1 ? "" : "s"}${result.emailRequested ? ` · ${result.emailSent} email${result.emailSent === 1 ? "" : "s"} sent${result.emailFailed ? ` · ${result.emailFailed} failed` : ""}` : ""}.`);
      await load();
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setBusy(false);
    }
  }

  return <div className="max-w-5xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-700">Portal communication</p><h1 className="font-serif text-3xl text-navy">Notifications and messages</h1><p className="mt-1 max-w-2xl text-sm text-muted">Send a private message to one colleague or share a notification with a selected staff group. Portal delivery is the default; email can be added when the school email service is configured.</p></div>
      <span className="rounded-full bg-violet-100 px-3 py-1 text-sm font-bold text-violet-900">{unread} unread</span>
    </header>

    {canSend ? <form ref={composeRef} className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-sky-50 p-5 shadow-card" onSubmit={send}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-serif text-xl text-navy">Compose message</h2><p className="mt-1 text-xs text-muted">Private messages go to one selected colleague. Group messages are visible in the portal inbox of each selected recipient.</p></div><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-800">Portal by default</span></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Title<input className={inputClass + " mt-1"} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="Staff meeting reminder" /></label>
        <label className="block text-sm font-semibold">Audience<select className={inputClass + " mt-1"} value={target} onChange={(event) => { setTarget(event.target.value); setPersonId(""); }}><option value="all_staff">All staff</option><option value="teacher">All teachers</option><option value="admin">All administrators</option><option value="super_admin">Super admins</option><option value="person">One private colleague</option></select></label>
      </div>
      {target === "person" ? <label className="mt-3 block text-sm font-semibold">Choose colleague<select className={inputClass + " mt-1"} value={personId} onChange={(event) => setPersonId(event.target.value)} required><option value="">Select a colleague</option>{recipients.filter((person) => person.id !== ws.me.id).map((person) => <option key={person.id} value={person.id}>{person.fullName} · {person.role}{person.email ? ` · ${person.email}` : ""}</option>)}</select>{selectedPerson ? <span className="mt-1 block text-xs font-normal text-muted">Private message to {selectedPerson.fullName}.</span> : null}</label> : null}
      <label className="mt-3 block text-sm font-semibold">Message<textarea className={inputClass + " mt-1 min-h-32 py-2"} value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} required placeholder="Write the message or notification…" /><span className="mt-1 block text-right text-xs font-normal text-muted">{body.length}/4,000</span></label>
      <fieldset className="mt-3 rounded-xl border border-line bg-white/80 p-3"><legend className="px-1 text-sm font-semibold text-navy">Send by</legend><div className="mt-1 grid gap-2 sm:grid-cols-3"><label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${delivery === "portal" ? "border-violet-500 bg-violet-50" : "border-line"}`}><input type="radio" name="message-delivery" checked={delivery === "portal"} onChange={() => setDelivery("portal")} /><span><strong>Portal</strong><span className="block text-xs font-normal text-muted">Default. Shows in the inbox and unread popup.</span></span></label><label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${delivery === "email" ? "border-violet-500 bg-violet-50" : "border-line"}`}><input type="radio" name="message-delivery" checked={delivery === "email"} onChange={() => setDelivery("email")} /><span><strong>Email only</strong><span className="block text-xs font-normal text-muted">Requires a configured school email sender.</span></span></label><label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${delivery === "both" ? "border-violet-500 bg-violet-50" : "border-line"}`}><input type="radio" name="message-delivery" checked={delivery === "both"} onChange={() => setDelivery("both")} /><span><strong>Portal and email</strong><span className="block text-xs font-normal text-muted">Sends through both channels.</span></span></label></div></fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3"><button className={btnClass} type="submit" disabled={busy || (target === "person" && !personId)}>{busy ? "Sending…" : "Send message"}</button><p className="text-xs text-muted">Email delivery reports success or failure after sending. Portal messages remain available in the recipient’s inbox.</p></div>
    </form> : <section className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">Your account can receive staff messages. Sending is available to active staff accounts.</section>}

    {canSend && replyingTo?.senderId ? <section ref={replyRef} className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-5 shadow-card" aria-labelledby="reply-dashboard-title"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-700">New reply dashboard</p><h2 id="reply-dashboard-title" className="font-serif text-xl text-navy">Reply to {replyingTo.senderName}</h2><p className="mt-1 text-sm text-muted">Your reply will be sent privately to the person who sent “{replyingTo.title}”.</p></div><button className={btnGhost} type="button" onClick={() => setReplyingTo(null)}>Cancel reply</button></div><form className="mt-4 space-y-3" onSubmit={sendReply}><label className="block text-sm font-semibold">Reply message<textarea className={inputClass + " mt-1 min-h-32 py-2"} value={replyBody} onChange={(event) => setReplyBody(event.target.value)} maxLength={4000} required autoFocus placeholder="Write your reply…" /><span className="mt-1 block text-right text-xs font-normal text-muted">{replyBody.length}/4,000</span></label><fieldset className="rounded-xl border border-emerald-200 bg-white/80 p-3"><legend className="px-1 text-sm font-semibold text-navy">Send reply by</legend><div className="mt-1 grid gap-2 sm:grid-cols-3"><label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${replyDelivery === "portal" ? "border-emerald-500 bg-emerald-50" : "border-line"}`}><input type="radio" name="reply-delivery" checked={replyDelivery === "portal"} onChange={() => setReplyDelivery("portal")} /><span><strong>Portal</strong><span className="block text-xs font-normal text-muted">Default.</span></span></label><label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${replyDelivery === "email" ? "border-emerald-500 bg-emerald-50" : "border-line"}`}><input type="radio" name="reply-delivery" checked={replyDelivery === "email"} onChange={() => setReplyDelivery("email")} /><span><strong>Email only</strong><span className="block text-xs font-normal text-muted">Uses the school email sender.</span></span></label><label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${replyDelivery === "both" ? "border-emerald-500 bg-emerald-50" : "border-line"}`}><input type="radio" name="reply-delivery" checked={replyDelivery === "both"} onChange={() => setReplyDelivery("both")} /><span><strong>Portal and email</strong><span className="block text-xs font-normal text-muted">Sends through both channels.</span></span></label></div></fieldset><button className={btnClass} type="submit" disabled={busy}>{busy ? "Sending reply…" : "Send reply"}</button></form></section> : null}

    <section className="rounded-2xl border border-line bg-card p-5 shadow-card"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-serif text-xl text-navy">My portal inbox</h2><p className="text-sm text-muted">Private messages and group notifications delivered to your account.</p></div><div className="flex gap-2"><button className={btnGhost} type="button" onClick={() => void load()} disabled={loading}>Refresh</button><button className={btnClass} type="button" onClick={() => void markAllRead()} disabled={!unread}>Mark all read</button></div></div>{loading ? <p className="mt-4 text-sm text-muted">Loading messages…</p> : rows.length ? <div className="mt-4 space-y-3">{rows.map((row) => <article key={row.id} className={`rounded-xl border p-4 ${row.isRead ? "border-line bg-paper/30" : "border-violet-300 bg-violet-50/70 shadow-sm"}`} onClick={() => void markOneRead(row)}><div className="flex flex-wrap items-start justify-between gap-2"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-navy">{row.title}</h3>{!row.isRead ? <span className="rounded-full bg-violet-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">New</span> : null}</div><p className="mt-1 text-xs text-muted">From {row.senderName} · {row.messageKind === "private" ? "Private message" : "Group notification"} · {new Date(row.createdAt).toLocaleString()}</p></div><span className="rounded-full border border-line bg-white px-2 py-1 text-[10px] font-semibold uppercase text-muted">{row.deliveryMode}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{row.body}</p>{row.senderId ? <div className="mt-4 flex justify-end"><button className={btnGhost} type="button" onClick={(event) => { event.stopPropagation(); void markOneRead(row); replyTo(row); }}>Reply to sender</button></div> : null}</article>)}</div> : <p className="mt-4 rounded-xl bg-paper p-4 text-sm text-muted">No portal messages yet.</p>}</section>
  </div>;
}
