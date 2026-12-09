"use client";
import { useState } from "react";
import { ts } from "@/lib/i18n-shop";
import { api, shopLive } from "@/lib/medusa-client";
import { medusaLocale } from "@/lib/medusa-config";

export default function NewsletterForm({ lang, emailLabel, note }: { lang: string; emailLabel: string; note: string }) {
  const shop = ts(lang);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const live = shopLive();
  return (
    <>
      {state === "done" ? (
        <p role="status">{shop.newsletterThanks}</p>
      ) : (
        <form
          className="footer-news"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setState("busy");
            try {
              await api("/store/newsletter", { auth: false, body: { email: f.get("email"), locale: medusaLocale(lang), website: f.get("website") || undefined } });
              setState("done");
            } catch {
              setState("error");
            }
          }}
        >
          <label className="sr-only" htmlFor="news-email">
            {emailLabel}
          </label>
          <input id="news-email" name="email" type="email" required placeholder={emailLabel} disabled={!live || state === "busy"} autoComplete="email" />
          <input name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <button type="submit" disabled={!live || state === "busy"} aria-label={shop.newsletterSubscribe}>
            →
          </button>
        </form>
      )}
      {state === "error" && (
        <p role="alert" style={{ fontSize: "0.8rem" }}>
          {shop.formError}
        </p>
      )}
      {!live && <p style={{ fontSize: "0.8rem", opacity: 0.7 }}>{note}</p>}
    </>
  );
}
