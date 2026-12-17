import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { NotFoundContent } from "@/components/layout/NotFoundContent";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col">
      <PublicNavbar user={null} />
      <NotFoundContent />
      <PublicFooter />
    </div>
  );
}
