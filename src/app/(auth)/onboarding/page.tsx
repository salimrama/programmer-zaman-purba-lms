import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { OnboardingWizard } from "../_components/OnboardingWizard";

export const metadata = {
  title: "Onboarding",
};

interface SessionUserShape {
  role?: string;
  status?: string;
}

function OnboardingFallback() {
  return (
    <div role="status" className="mx-auto max-w-4xl">
      <span className="sr-only">Memuat halaman onboarding...</span>
      <div
        aria-hidden="true"
        className="min-h-[520px] animate-pulse rounded-2xl border-[1.5px] border-ink bg-surface p-8 shadow-hard"
      />
    </div>
  );
}

async function OnboardingGate() {
  await connection();
  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null);

  if (!session?.user) {
    redirect(`/masuk?next=${encodeURIComponent("/onboarding")}`);
  }

  const user = session.user as SessionUserShape;

  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
    redirect("/admin");
  }

  if (user.status && user.status !== "ACTIVE") {
    redirect(`/sesi-berakhir?next=${encodeURIComponent("/onboarding")}`);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <OnboardingWizard />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <OnboardingGate />
    </Suspense>
  );
}
