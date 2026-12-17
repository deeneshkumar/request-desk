"use client";

import { FilePlus2, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { RequestItem } from "@/lib/workflow";
import { api, ClientError, errorMessage } from "./api";
import { Dialog } from "./dialog";

type Source = "gemini" | "local";
const example = "We need approval to buy six ergonomic keyboards for the support team. Estimated total is $480. The existing keyboards are worn and two have stopped working. Please review before the next equipment order.";

export function NewRequest({ source, onClose, onSave }: { source: Source; onClose: () => void; onSave: (item: RequestItem) => void }) {
  const [mode, setMode] = useState<"manual" | "notes">("manual");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [extracted, setExtracted] = useState<Source>();

  function toggle(next: typeof mode) {
    setMode(next);
    setError("");
    setFields({});
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setFields({});
    try {
      if (mode === "notes") {
        const result = await api<{ fields: { title: string; description: string }; source: Source }>("/api/extract", "POST", { notes });
        setTitle(result.fields.title);
        setDescription(result.fields.description);
        setExtracted(result.source);
        setMode("manual");
      } else {
        onSave(await api<RequestItem>("/api/requests", "POST", { title, description }));
      }
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof ClientError) setFields(failure.fields);
    } finally {
      setPending(false);
    }
  }

  return <Dialog title="New request" description="Prepare a draft for your reviewer." onClose={() => { if (!pending) onClose(); }}>
    <div className="form-modes" aria-label="Draft method">
      <button type="button" disabled={pending} aria-pressed={mode === "manual"} onClick={() => toggle("manual")}><FilePlus2 size={16} /> Write manually</button>
      <button type="button" disabled={pending} aria-pressed={mode === "notes"} onClick={() => toggle("notes")}><Sparkles size={16} /> Extract from notes</button>
    </div>
    <form onSubmit={submit}>
      {error && <p className="notice error" role="alert">{error}</p>}
      {mode === "notes" ? <>
        <div className="field-row"><label htmlFor="notes">Request notes</label><button type="button" className="text-button" disabled={pending} onClick={() => setNotes(example)}>Use example</button></div>
        <textarea id="notes" name="notes" rows={6} minLength={12} maxLength={6000} required value={notes} onChange={(event) => setNotes(event.target.value)} aria-invalid={Boolean(fields.notes)} aria-describedby="notes-info" />
        <p id="notes-info" className="field-help">{fields.notes ?? (source === "gemini" ? "Notes are sent to Gemini to suggest a title and description. Use sample data for this demo." : "Local preview uses simple text extraction. Review the suggested fields before saving.")}</p>
      </> : <>
        {extracted && <p className="notice" role="status"><Sparkles size={16} /> {extracted === "gemini" ? "Gemini suggestion ready." : "Local preview ready."} Review and edit the fields before saving.</p>}
        <label htmlFor="request-title">Title</label>
        <input id="request-title" name="title" maxLength={100} required value={title} onChange={(event) => setTitle(event.target.value)} aria-invalid={Boolean(fields.title)} aria-describedby={fields.title ? "title-error" : undefined} />
        {fields.title && <p id="title-error" className="field-error">{fields.title}</p>}
        <label htmlFor="request-description">Description</label>
        <textarea id="request-description" name="description" rows={5} maxLength={4000} required value={description} onChange={(event) => setDescription(event.target.value)} aria-invalid={Boolean(fields.description)} aria-describedby={fields.description ? "description-error" : undefined} />
        {fields.description && <p id="description-error" className="field-error">{fields.description}</p>}
      </>}
      <div className="dialog-actions">
        <button type="button" className="button secondary" disabled={pending} onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary" disabled={pending}>{pending ? "Working…" : mode === "notes" ? "Extract draft" : "Save draft"}</button>
      </div>
    </form>
  </Dialog>;
}
