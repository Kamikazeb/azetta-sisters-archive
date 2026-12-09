"use client";
/** Contact and made-to-measure forms: messages go to the shop backend (admin → Messages) and by email. */
import { useState } from "react";
import { ts } from "@/lib/i18n-shop";
import { api, shopLive } from "@/lib/medusa-client";
import { medusaLocale } from "@/lib/medusa-config";
import type { ContentPage } from "@/lib/types";

const key = (name: string) => name.replace(/^contact\[|\]$/g, "");

export default function ContactForm({ fields, kind, lang, send, email, inactiveNote }: { fields: ContentPage["formFields"]; kind: "contact" | "bespoke"; lang: string; send: string; email?: string; inactiveNote: string }) {
  const shop = ts(lang);
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const live = shopLive();

  if (state === "sent")
    return (
      <p className="notice" role="status">
        {shop.formSent}
      </p>
    );

  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const extra: Record<string, string> = {};
        for (const f of fields) {
          const k = key(f.name);
          if (["name", "email", "body", "Téléphone"].includes(k)) continue;
          const v = String(data.get(f.name) ?? "").trim();
          if (v) extra[f.label.replace(/\s*\*$/, "")] = v;
        }
        setState("busy");
        try {
          await api("/store/contact", {
            auth: false,
            body: {
              kind,
              name: data.get("contact[name]"),
              email: data.get("contact[email]"),
              phone: data.get("contact[Téléphone]") || undefined,
              body: data.get("contact[body]") || "",
              fields: extra,
              locale: medusaLocale(lang),
              page_url: window.location.href,
              website: data.get("website") || undefined,
            },
          });
          setState("sent");
        } catch {
          setState("error");
        }
      }}
    >
      {!live && (
        <p className="notice" style={{ margin: 0 }}>
          {inactiveNote} {email && <a href={`mailto:${email}`}>{email}</a>}
        </p>
      )}
      <fieldset disabled={!live || state === "busy"} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: "1rem" }}>
        {fields.map((f) => (
          <label key={f.name}>
            {f.label.replace(/\s*\*$/, "")}
            {f.required && <span aria-hidden="true"> *</span>}
            {f.type === "textarea" ? <textarea name={f.name} required={f.required} maxLength={5000} /> : <input type={f.type} name={f.name} required={f.required} maxLength={500} autoComplete={key(f.name) === "email" ? "email" : key(f.name) === "name" ? "name" : undefined} />}
          </label>
        ))}
        {/* Spam trap: hidden from people, filled by bots. */}
        <label className="hp" aria-hidden="true">
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
        {state === "error" && (
          <p className="field-error" role="alert">
            {shop.formError} {email && <a href={`mailto:${email}`}>{email}</a>}
          </p>
        )}
        <button type="submit" className="btn">
          {state === "busy" ? shop.loading : send}
        </button>
      </fieldset>
    </form>
  );
}
