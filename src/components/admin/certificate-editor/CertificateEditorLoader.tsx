"use client";

import dynamic from "next/dynamic";
import type { CertificateEditorProps } from "./types";

const CertificateEditor = dynamic(
  () =>
    import("./CertificateEditor").then((module) => module.CertificateEditor),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-2xl border border-subtle bg-surface p-8 text-center text-sm text-muted">
        Memuat editor sertifikat...
      </div>
    ),
  },
);

export function CertificateEditorLoader(props: CertificateEditorProps) {
  return <CertificateEditor {...props} />;
}
