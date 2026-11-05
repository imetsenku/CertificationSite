"use client";

import { useActionState } from "react";
import { updateClassEstimatedHours, type CreateClassState } from "./actions";

const initial: CreateClassState = { error: null, ok: false };

export function EstimatedHoursForm({
  classId,
  hours,
}: {
  classId: string;
  hours: number | null;
}) {
  const [state, action, pending] = useActionState(updateClassEstimatedHours, initial);

  return (
    <form action={action} className="hours-form">
      <input type="hidden" name="classId" value={classId} />
      <label htmlFor="roster-estimated-hours">Recommended hours</label>
      <input
        className="field"
        id="roster-estimated-hours"
        name="estimatedHours"
        type="number"
        inputMode="numeric"
        min={1}
        max={400}
        step={1}
        required
        defaultValue={hours ?? ""}
        placeholder="70"
      />
      <button className="btn btn-secondary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {state.error ? <p className="form-error">{state.error}</p> : null}
      {state.ok && !state.error ? <p className="muted">Saved.</p> : null}
    </form>
  );
}