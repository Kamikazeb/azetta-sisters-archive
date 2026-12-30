"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { CloseIcon } from "./Icons";

export type GalleryImage = { src: string; thumb: string; alt: string; w: number | null; h: number | null };

export default function ProductGallery({ images, lang, title }: { images: GalleryImage[]; lang: string; title: string }) {
  const s = t(lang);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const n = images.length;

  const go = useCallback(
    (i: number, smooth = true) => {
      const next = (i + n) % n;
      setIndex(next);
      const el = track.current;
      if (el) el.scrollTo({ left: next * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
    },
    [n],
  );

  // Keep index in sync with swipe/scroll on touch devices.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    // Only sync once scrolling settles, so programmatic smooth scrolls don't flicker the index.
    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))), 120);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Variant picker → show the variant's image.
  useEffect(() => {
    const on = (e: Event) => {
      const i = (e as CustomEvent<number>).detail;
      if (typeof i === "number" && i >= 0 && i < n) go(i);
    };
    window.addEventListener("tarakna:variant-image", on);
    return () => window.removeEventListener("tarakna:variant-image", on);
  }, [go, n]);

  useEffect(() => {
    if (!zoom) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(false);
      if (e.key === "ArrowRight") go(index + 1, false);
      if (e.key === "ArrowLeft") go(index - 1, false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [zoom, index, go]);

  if (!n) return <div className="media" style={{ aspectRatio: "4/5" }} aria-label={title} />;

  return (
    <div className={n > 1 ? "gallery" : "gallery gallery--single"} aria-roledescription="carousel" aria-label={title}>
      {n > 1 && (
        <ul className="gallery-thumbs">
          {images.map((im, i) => (
            <li key={im.src}>
              <button type="button" aria-current={i === index ? "true" : undefined} aria-label={s.image(i + 1, n)} onClick={() => go(i)}>
                <img src={im.thumb} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="gallery-stage">
        <div
          className="gallery-track"
          ref={track}
          tabIndex={0}
          aria-label={s.image(index + 1, n)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              go(index + 1);
            }
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              go(index - 1);
            }
          }}
        >
          {images.map((im, i) => (
            <button
              type="button"
              key={im.src}
              className="gallery-slide"
              aria-label={`${im.alt || title} — ${s.image(i + 1, n)}`}
              aria-hidden={i !== index}
              tabIndex={i === index ? 0 : -1}
              onClick={() => {
                setIndex(i);
                setZoom(true);
              }}
            >
              <img src={im.src} alt={im.alt} width={im.w ?? undefined} height={im.h ?? undefined} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} />
            </button>
          ))}
        </div>
        {n > 1 && (
          <div className="gallery-nav">
            <span className="gallery-count" aria-hidden="true">
              {index + 1} / {n}
            </span>
            <button type="button" onClick={() => go(index - 1)} aria-label={s.previousImage}>
              ←
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label={s.nextImage}>
              →
            </button>
          </div>
        )}
      </div>
      {zoom && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={s.image(index + 1, n)} onClick={() => setZoom(false)}>
          <img src={images[index].src} alt={images[index].alt} />
          <button ref={closeBtn} type="button" className="icon-btn" aria-label={s.close} onClick={() => setZoom(false)}>
            <CloseIcon />
          </button>
          {n > 1 && (
            <div className="gallery-nav" onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => go(index - 1, false)} aria-label={s.previousImage}>
                ←
              </button>
              <span className="gallery-count">
                {index + 1} / {n}
              </span>
              <button type="button" onClick={() => go(index + 1, false)} aria-label={s.nextImage}>
                →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
