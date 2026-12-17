"use client";

import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Check, ChevronRight, CircleCheck, Clock3, FileText, Inbox,
  LayoutGrid, ListTodo, Plus, ReceiptText, Search, Send, UserRound, X, type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { availableActions, statuses, statusLabel, type Action, type RequestItem, type Role, type Status } from "@/lib/workflow";
import { api, ClientError, errorMessage } from "./api";
import { Dialog } from "./dialog";
import { NewRequest } from "./new-request";

type Workspace = { role: Role; actorId: string; requests: RequestItem[]; extraction: "gemini" | "local" };
type View = "overview" | "queue";
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const roleLabel: Record<Role, string> = { creator: "Creator", reviewer: "Reviewer" };
const actionLabel: Record<Action, string> = { submit: "Submit for review", approve: "Approve request", reject: "Reject request", cancel: "Cancel request" };
const activityLabel: Record<Status, string> = { draft: "Draft created", submitted: "Submitted for review", approved: "Request approved", rejected: "Request rejected", cancelled: "Request cancelled" };
const resultLabel: Record<Action, string> = { submit: "Request submitted for review.", approve: "Request approved.", reject: "Request rejected.", cancel: "Request cancelled." };
const stats: { key: "all" | Status; label: string; icon: LucideIcon; style: string }[] = [
  { key: "all", label: "Total requests", icon: FileText, style: "violet" },
  { key: "submitted", label: "Awaiting review", icon: Clock3, style: "amber" },
  { key: "approved", label: "Approved", icon: CircleCheck, style: "green" },
  { key: "draft", label: "Drafts", icon: ListTodo, style: "slate" },
];

function StatusBadge({ status }: { status: Status }) {
  return <span className={`status ${status}`}><span />{statusLabel[status]}</span>;
}

export function Dashboard() {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [view, setView] = useState<View>("overview");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [newRequest, setNewRequest] = useState(false);
  const [action, setAction] = useState<Action>();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const initialized = useRef(false);
  const details = useRef<HTMLElement>(null);

  async function changeRole(role?: Role) {
    setBusy(true);
    setPageError("");
    try {
      const data = await api<Workspace>("/api/session", "POST", role ? { role } : {});
      setWorkspace(data);
      if (role) setNotice(`Viewing as ${roleLabel[role]}.`);
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      void changeRole();
    }
  }, []);

  const items = workspace?.requests ?? [];
  const pendingCount = items.filter((item) => item.status === "submitted").length;
  const currentFilter = view === "queue" ? "submitted" : filter;
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = items.filter((item) => (currentFilter === "all" || item.status === currentFilter)
    && `${item.title} ${item.description}`.toLowerCase().includes(normalizedQuery));
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  const permitted = selected && workspace ? availableActions(selected, workspace.role, workspace.actorId) : [];

  function navigate(next: View, status: Status | "all" = "all") {
    setView(next);
    setFilter(status);
    setQuery("");
    setSelectedId("");
  }

  function select(id: string) {
    setSelectedId(id);
    if (window.matchMedia("(max-width: 800px)").matches) details.current?.scrollIntoView({ block: "start" });
  }

  function saved(item: RequestItem) {
    setWorkspace((prev) => prev && { ...prev, requests: [item, ...prev.requests] });
    navigate("overview");
    setSelectedId(item.id);
    setNewRequest(false);
    setNotice("Draft saved.");
  }

  async function confirmAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !action) return;
    setBusy(true);
    setActionError("");
    try {
      const updated = await api<RequestItem>(`/api/requests/${selected.id}`, "PATCH", { action, version: selected.version, note });
      setWorkspace((prev) => prev && { ...prev, requests: prev.requests.map((item) => item.id === updated.id ? updated : item) });
      if (view === "queue" || filter !== "all") navigate("overview");
      setSelectedId(updated.id);
      setNotice(resultLabel[action]);
      setAction(undefined);
    } catch (error) {
      setActionError(errorMessage(error));
      if (error instanceof ClientError && error.status === 409) {
        try {
          const requests = await api<RequestItem[]>("/api/requests");
          setWorkspace((prev) => prev && { ...prev, requests });
          setAction(undefined);
          setPageError(error.message);
        } catch { /* The action dialog keeps the original error visible. */ }
      }
    } finally {
      setBusy(false);
    }
  }

  const role = workspace?.role;
  return <div className="shell">
    <aside className="sidebar" aria-label="Workspace">
      <a className="brand" href="/"><div className="brand-mark"><ReceiptText size={23} /></div><div><strong>Request Desk</strong><small>Approval workspace</small></div></a>
      <div className="side-main">
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          <button className={view === "overview" ? "current" : ""} aria-current={view === "overview" ? "page" : undefined} onClick={() => navigate("overview")}><LayoutGrid size={18} /> <span>Overview</span></button>
          <button className={view === "queue" ? "current" : ""} aria-current={view === "queue" ? "page" : undefined} onClick={() => navigate("queue")}><Inbox size={18} /> <span>Review queue</span><span className="nav-count">{pendingCount}</span></button>
        </nav>
      </div>
      <div className="side-bottom"><div className="profile-icon"><UserRound size={19} /></div><div><strong>Demo workspace</strong><small>{role ? `${roleLabel[role]} access` : "Connecting…"}</small></div></div>
    </aside>

    <div className="surface">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{view === "overview" ? "Overview" : "Review queue"}</strong></div>
        <div className="switcher"><span>View as</span><div className="role-switch" aria-label="Demo role">
          {(["creator", "reviewer"] as const).map((option) => <button key={option} type="button" aria-pressed={role === option} disabled={busy || !workspace} onClick={() => { if (role !== option) void changeRole(option); }}>{roleLabel[option]}</button>)}
        </div></div>
      </header>

      <main>
        <section className="hero" aria-labelledby="page-heading">
          <div><h1 id="page-heading">{view === "overview" ? "Requests overview" : "Review queue"}</h1>
            <p>{view === "overview" ? "Create, track, and review requests in one place." : "Review submitted requests and record your decision."}</p></div>
          {role === "creator" && view === "overview" && <button className="button hero-button" onClick={() => setNewRequest(true)}><Plus size={18} /> New request</button>}
          {view === "queue" && <button className="button hero-button" onClick={() => navigate("overview")}>All requests <ArrowRight size={17} /></button>}
        </section>

        {pageError && <div className="notice error" role="alert">{pageError}{!workspace && <button className="text-button" disabled={busy} onClick={() => void changeRole()}>Retry</button>}</div>}
        <div className="feedback" role="status">{notice && <div className="notice success"><Check size={16} />{notice}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={15} /></button></div>}</div>

        {view === "overview" && <section className="metrics" aria-label="Request totals">
          {stats.map(({ key, label, icon: Icon, style }) => <button className="metric" key={key} disabled={!workspace} onClick={() => navigate("overview", key)} aria-pressed={filter === key}>
            <div className="metric-top"><span className={`metric-icon ${style}`}><Icon size={19} /></span><ArrowUpRight size={16} className="metric-arrow" /></div>
            <strong>{workspace ? (key === "all" ? items.length : items.filter((item) => item.status === key).length) : "–"}</strong><span>{label}</span>
          </button>)}
        </section>}

        <div className="request-grid">
          <section className="panel request-list" aria-labelledby="requests-heading">
            <div className="panel-head"><div><h2 id="requests-heading">{view === "overview" ? "All requests" : "Awaiting review"}</h2><p>{view === "overview" ? "Browse requests across every stage." : "Only submitted requests appear in this queue."}</p></div></div>
            <div className="list-controls">
              <div className="search"><Search size={17} /><input aria-label="Search requests" placeholder="Search requests…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
              {view === "overview" && <select aria-label="Filter by status" value={filter} onChange={(event) => setFilter(event.target.value as Status | "all")}><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabel[status]}</option>)}</select>}
            </div>
            <div className="list-labels" aria-hidden="true"><span>Request</span><span>Status</span></div>
            <div className="rows">
              {filtered.map((item) => <button key={item.id} className={`request-row${selected?.id === item.id ? " active" : ""}`} aria-pressed={selected?.id === item.id} onClick={() => select(item.id)}>
                <span className="row-title"><span className="file-icon"><FileText size={18} /></span><span><strong>{item.title}</strong><small>{date.format(new Date(item.createdAt))}</small></span></span>
                <StatusBadge status={item.status} />
              </button>)}
              {filtered.length === 0 && <div className="empty"><Inbox size={24} /><strong>{!workspace && !pageError ? "Opening your workspace…" : "No requests to show"}</strong>{workspace && <p>{normalizedQuery || filter !== "all" ? "Try a different search or status." : view === "queue" ? "Submitted requests will appear here." : "Create a draft to get started."}</p>}</div>}
            </div>
            <footer className="list-footer">{filtered.length} {filtered.length === 1 ? "request" : "requests"}</footer>
          </section>

          <section ref={details} className="panel detail" aria-labelledby="details-heading">
            <div className="panel-head detail-head"><h2 id="details-heading">Request details</h2><ArrowDownRight size={17} /></div>
            {selected ? <>
              <div className="detail-summary"><StatusBadge status={selected.status} /><h3>{selected.title}</h3><p>Created {date.format(new Date(selected.createdAt))}</p></div>
              <div className="detail-description"><h4>Description</h4><p>{selected.description}</p></div>
              {permitted.length > 0 && <div className="detail-actions">{permitted.map((option) => <button key={option} type="button" className={`button ${option === "submit" || option === "approve" ? "primary" : "secondary"}`} disabled={busy} onClick={() => { setNote(""); setActionError(""); setAction(option); }}>
                {option === "submit" && <Send size={15} />}{option === "approve" && <Check size={16} />}{actionLabel[option]}
              </button>)}</div>}
              <div className="detail-activity"><h4>Activity</h4><ol>{[...selected.activity].reverse().map((entry, index) => <li key={index}><span className={`timeline-dot ${entry.status}`} /><div><strong>{activityLabel[entry.status]}</strong><small>{roleLabel[entry.role]} · {date.format(new Date(entry.at))}</small>{entry.note && <p>{entry.note}</p>}</div></li>)}</ol></div>
            </> : <div className="empty"><FileText size={24} /><strong>No request selected</strong><p>Select a request to view its details.</p></div>}
          </section>
        </div>
      </main>
    </div>

    {newRequest && workspace && <NewRequest source={workspace.extraction} onClose={() => setNewRequest(false)} onSave={saved} />}
    {action && selected && <Dialog title={actionLabel[action]} description={selected.title} onClose={() => { if (!busy) setAction(undefined); }}>
      <form onSubmit={confirmAction}>
        {actionError && <p className="notice error" role="alert">{actionError}</p>}
        <label htmlFor="action-note">Activity note <span className="muted">(optional)</span></label>
        <textarea id="action-note" rows={3} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <div className="dialog-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => setAction(undefined)}>Go back</button><button type="submit" className={`button ${action === "reject" || action === "cancel" ? "danger" : "primary"}`} disabled={busy}>{busy ? "Updating…" : actionLabel[action]}</button></div>
      </form>
    </Dialog>}
  </div>;
}
