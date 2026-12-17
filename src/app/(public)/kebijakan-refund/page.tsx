import { LegalPageLayout } from "../_components/LegalPageLayout";
import { REFUND_DOCUMENT } from "../_lib/legal-content";

export const metadata = {
  title: "Kebijakan Refund",
};

export default function KebijakanRefundPage() {
  return <LegalPageLayout document={REFUND_DOCUMENT} />;
}
