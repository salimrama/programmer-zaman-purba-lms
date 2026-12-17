import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { AnimatedAuthCard } from "@/components/auth/AnimatedAuthCard";
import { AuthPageFallback } from "../_components/AuthCards";
import { getSafeNextPath, resolveStudentDestination } from "../_lib/auth";

export const metadata = {
  title: "Masuk",
};

interface MasukPageProps {
  searchParams: Promise<{
    next?: string | string[];
    email?: string | string[];
  }>;
}

interface SessionUserShape {
  role?: string;
  status?: string;
}

async function MasukContent({ searchParams }: MasukPageProps) {
  await connection();
  const params = await searchParams;
  const nextValue = Array.isArray(params.next) ? params.next[0] : params.next;
  const emailValue = Array.isArray(params.email) ? params.email[0] : params.email;
  const safeNext = getSafeNextPath(nextValue);

  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null);
  if (session?.user) {
    const user = session.user as SessionUserShape;
    if (user.status === "ACTIVE") {
      redirect(resolveStudentDestination(safeNext, user.role));
    }
  }

  return (
    <AnimatedAuthCard
      initialMode="login"
      nextPath={safeNext}
      initialEmail={
        typeof emailValue === "string" ? emailValue.slice(0, 254) : ""
      }
    />
  );
}

export default function MasukPage({ searchParams }: MasukPageProps) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <MasukContent searchParams={searchParams} />
    </Suspense>
  );
}
