import { LegalPageLayout } from "../_components/LegalPageLayout";
import { SYARAT_DOCUMENT } from "../_lib/legal-content";

export const metadata = {
  title: "Syarat & Ketentuan",
};

export default function SyaratPage() {
  return <LegalPageLayout document={SYARAT_DOCUMENT} />;
}
