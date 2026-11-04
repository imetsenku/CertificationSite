"use client";

import { useActionState, useEffect, useRef } from "react";
import { createClass, type CreateClassState } from "./actions";

const initial: CreateClassState = { error: null, ok: false };

export function CreateClassForm() {
  const [state, action, pending] = useActionState(createClass, initial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
    }
  }, [state.ok]);

  return (
    <form ref={formRef} action={action} className="create-card">
      <h2 className="card-title">New class</h2>
      <p className="muted">
        Paste any launch URL from the assigned course. We store the course id, not the lesson view.
      </p>
      <div className="field-group">
        <label htmlFor="class-name">Class name</label>
        <input
          className="field"
          id="class-name"
          name="name"
          required
          placeholder="ITN 101 — Introduction to Networks"
        />
      </div>
      <div className="field-group">
        <label htmlFor="class-url">NetAcad launch URL</label>
        <input
          className="field"
          id="class-url"
          name="url"
          required
          placeholder="https://www.netacad.com/launch?id=…"
        />
      </div>
      {state.error ? <p className="form-error">{state.error}</p> : null}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create class"}
      </button>
    </form>
  );
}
