import type { ContentPage } from "@/lib/types";

/** Renders a source form with its fields, but disabled: submissions stay off until a backend exists. */
export default function InactiveForm({ fields, note, send, email }: { fields: ContentPage["formFields"]; note: string; send: string; email?: string }) {
  return (
    <form className="form" aria-describedby="form-note" action="#" method="post">
      <p id="form-note" className="notice" style={{ margin: 0 }}>
        {note}
        {email && (
          <>
            {" "}
            <a href={`mailto:${email}`}>{email}</a>
          </>
        )}
      </p>
      <fieldset disabled style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: "1rem" }}>
        {fields.map((f) => (
          <label key={f.name}>
            {f.label.replace(/\s*\*$/, "")}
            {f.required && <span aria-hidden="true"> *</span>}
            {f.type === "textarea" ? <textarea name={f.name} required={f.required} /> : <input type={f.type} name={f.name} required={f.required} />}
          </label>
        ))}
        <button type="submit" className="btn" aria-disabled="true">
          {send}
        </button>
      </fieldset>
    </form>
  );
}
