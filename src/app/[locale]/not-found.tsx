import Link from "next/link";

export default function LocaleNotFound() {
  return (
    <section className="wrap section" style={{ minHeight: "50vh" }}>
      <p className="eyebrow">404</p>
      <h1 className="display display-l" style={{ margin: "1rem 0 2rem" }}>
        Page introuvable · Page not found
      </h1>
      <Link className="btn" href="/">
        Tarakna Sisters
      </Link>
    </section>
  );
}
