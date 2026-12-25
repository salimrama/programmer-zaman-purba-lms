"use client";

import type { CSSProperties } from "react";
import Link from "next/link";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const PAGE_CSS = `
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  html,
  body {
    margin: 0;
    min-height: 100%;
  }

  body {
    background-color: #f4f2ec;
    color: #182218;
    font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif;
  }

  .pzp-global-error-primary {
    cursor: pointer;
    transition: background-color 150ms ease-out;
  }

  .pzp-global-error-primary:hover {
    background-color: #e55435;
  }

  .pzp-global-error-secondary {
    transition: background-color 150ms ease-out;
  }

  .pzp-global-error-secondary:hover {
    background-color: #f4f2ec;
  }

  .pzp-global-error-primary:focus-visible,
  .pzp-global-error-secondary:focus-visible,
  .pzp-global-error-link:focus-visible {
    outline: 3px solid #182218;
    outline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    .pzp-global-error-primary,
    .pzp-global-error-secondary {
      transition: none;
    }
  }
`;

const mainStyle: CSSProperties = {
  display: "flex",
  minHeight: "100vh",
  alignItems: "center",
  justifyContent: "center",
  padding: "24px",
  backgroundColor: "#f4f2ec",
};

const cardStyle: CSSProperties = {
  width: "100%",
  maxWidth: "36rem",
  border: "2px solid #182218",
  borderRadius: "24px",
  backgroundColor: "#faf9f5",
  boxShadow: "5px 5px 0 #182218",
  padding: "clamp(24px, 6vw, 44px)",
  textAlign: "center",
};

const codeStyle: CSSProperties = {
  margin: 0,
  fontFamily:
    '"Playfair Display", Georgia, "Times New Roman", serif',
  fontSize: "clamp(4rem, 16vw, 5.5rem)",
  fontWeight: 600,
  lineHeight: 1,
  letterSpacing: "-0.02em",
  color: "#182218",
};

const eyebrowStyle: CSSProperties = {
  margin: "20px 0 0",
  fontSize: "11px",
  fontWeight: 600,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "#5c635a",
};

const headingStyle: CSSProperties = {
  margin: "12px 0 0",
  fontFamily:
    '"Playfair Display", Georgia, "Times New Roman", serif',
  fontSize: "clamp(1.5rem, 5vw, 1.875rem)",
  fontWeight: 600,
  lineHeight: 1.15,
  letterSpacing: "-0.02em",
  color: "#182218",
};

const textStyle: CSSProperties = {
  margin: "12px auto 0",
  maxWidth: "28rem",
  fontSize: "0.9375rem",
  lineHeight: 1.65,
  color: "#5c635a",
};

const digestStyle: CSSProperties = {
  margin: "10px 0 0",
  fontSize: "0.75rem",
  color: "#5c635a",
};

const actionsStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "center",
  gap: "12px",
  marginTop: "24px",
};

const primaryButtonStyle: CSSProperties = {
  minHeight: "44px",
  border: "1.5px solid #182218",
  borderRadius: "9999px",
  backgroundColor: "#f26444",
  boxShadow: "3px 3px 0 #182218",
  padding: "10px 20px",
  fontFamily: "inherit",
  fontSize: "0.875rem",
  fontWeight: 500,
  color: "#182218",
};

const secondaryLinkStyle: CSSProperties = {
  display: "inline-flex",
  minHeight: "44px",
  alignItems: "center",
  justifyContent: "center",
  border: "1.5px solid #182218",
  borderRadius: "12px",
  backgroundColor: "#faf9f5",
  boxShadow: "3px 3px 0 #182218",
  padding: "10px 20px",
  fontSize: "0.875rem",
  fontWeight: 500,
  color: "#182218",
  textDecoration: "none",
};

const contactLinkStyle: CSSProperties = {
  display: "inline-flex",
  minHeight: "44px",
  alignItems: "center",
  padding: "0 4px",
  fontSize: "0.875rem",
  fontWeight: 500,
  color: "#182218",
  textUnderlineOffset: "4px",
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const digest =
    error && typeof error === "object" && "digest" in error
      ? error.digest
      : undefined;

  return (
    <html lang="id">
      <head>
        <title>Ada gangguan sistem | Programmer Zaman Purba</title>
        <style>{PAGE_CSS}</style>
      </head>
      <body>
        <main style={mainStyle}>
          <div style={cardStyle}>
            <p aria-hidden="true" style={codeStyle}>
              500
            </p>
            <p style={eyebrowStyle}>Programmer Zaman Purba</p>
            <h1 style={headingStyle}>Ada gangguan sistem</h1>
            <p style={textStyle}>
              Permintaanmu gagal diproses karena gangguan di server. Coba lagi
              beberapa saat lagi.
            </p>
            {digest ? (
              <p style={digestStyle}>Kode referensi: {digest}</p>
            ) : null}
            <div style={actionsStyle}>
              <button
                type="button"
                className="pzp-global-error-primary"
                onClick={() => reset()}
                style={primaryButtonStyle}
              >
                Coba lagi
              </button>
              <Link
                href="/"
                prefetch={false}
                className="pzp-global-error-secondary"
                style={secondaryLinkStyle}
              >
                Kembali ke beranda
              </Link>
              <Link
                href="/kontak"
                prefetch={false}
                className="pzp-global-error-link"
                style={contactLinkStyle}
              >
                Hubungi admin
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
