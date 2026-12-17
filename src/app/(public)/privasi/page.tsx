import { LegalPageLayout } from "../_components/LegalPageLayout";
import { PRIVASI_DOCUMENT } from "../_lib/legal-content";

export const metadata = {
  title: "Kebijakan Privasi",
};

export default function PrivasiPage() {
  return <LegalPageLayout document={PRIVASI_DOCUMENT} />;
}
