import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/manrope/index.css";
import "./globals.css";

export default function NotFound() {
  return (
    <html lang="fr">
      <body>
        <main className="wrap section" style={{ minHeight: "70vh" }}>
          <p className="eyebrow">404</p>
          <h1 className="display display-l" style={{ margin: "1rem 0 2rem" }}>
            Page introuvable · Page not found
          </h1>
          <a className="btn" href="/">
            Tarakna Sisters
          </a>
        </main>
      </body>
    </html>
  );
}
