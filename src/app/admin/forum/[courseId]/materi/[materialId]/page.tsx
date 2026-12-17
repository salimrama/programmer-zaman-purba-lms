import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminEmpty,
  AdminPageHeader,
  KpiCard,
} from "@/components/admin";
import { ForumReplyForm } from "@/components/admin/ForumReplyForm";
import { Badge, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, getInitials } from "@/lib/utils";
import { formatDateTimeId } from "@/app/admin/_lib/format";

export const instant = false;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminForumMaterialPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string; materialId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { courseId, materialId } = await params;
  const query = await searchParams;
  const status = firstParam(query.status) || "all";

  const material = await prisma.material.findUnique({
    where: { id: materialId },
    include: {
      chapter: {
        select: {
          title: true,
          order: true,
          courseId: true,
          course: { select: { id: true, title: true, slug: true } },
        },
      },
      forumThreads: {
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { name: true, email: true } },
          replies: {
            orderBy: { createdAt: "asc" },
            include: {
              user: { select: { name: true, role: true } },
            },
          },
        },
      },
    },
  });

  if (!material || material.chapter.courseId !== courseId) {
    notFound();
  }

  const allThreads = material.forumThreads;
  const pendingCount = allThreads.filter(
    (thread) => !thread.isAnsweredByAdmin,
  ).length;
  const answeredCount = allThreads.length - pendingCount;
  const safeStatus = ["all", "pending", "answered"].includes(status)
    ? status
    : "all";

  const threads = allThreads.filter((thread) => {
    if (safeStatus === "pending") {
      return !thread.isAnsweredByAdmin;
    }
    if (safeStatus === "answered") {
      return thread.isAnsweredByAdmin;
    }
    return true;
  });

  const tabs = [
    { key: "all", label: `Semua (${allThreads.length})` },
    { key: "pending", label: `Menunggu (${pendingCount})` },
    { key: "answered", label: `Sudah dijawab (${answeredCount})` },
  ];

  const course = material.chapter.course;

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow={`Overview / Forum / ${course.title} / ${material.title}`}
        title="Jawab pertanyaan"
        description={`${material.chapter.title} · ${course.title}`}
        actions={
          <Link
            href={`/admin/forum/${course.id}`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke kelas
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total pertanyaan"
          value={allThreads.length.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Menunggu jawaban"
          value={pendingCount.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Sudah dijawab"
          value={answeredCount.toLocaleString("id-ID")}
        />
      </div>

      <nav
        aria-label="Filter status pertanyaan"
        className="mt-5 flex flex-wrap items-center gap-2"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={
              tab.key === "all"
                ? `/admin/forum/${course.id}/materi/${material.id}`
                : `/admin/forum/${course.id}/materi/${material.id}?status=${tab.key}`
            }
            aria-current={safeStatus === tab.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
              safeStatus === tab.key
                ? "border-ink bg-olive text-surface focus-visible:outline-[#b8e356]"
                : "border-subtle bg-surface text-ink hover:border-ink",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      <div className="mt-5 space-y-4">
        {threads.length === 0 ? (
          <AdminEmpty
            title={
              allThreads.length === 0
                ? "Belum ada pertanyaan"
                : "Tidak ada pertanyaan yang cocok"
            }
            description={
              allThreads.length === 0
                ? "Pertanyaan siswa pada materi ini akan tampil di sini."
                : "Ubah filter status untuk melihat pertanyaan lain."
            }
          />
        ) : (
          threads.map((thread) => (
            <article
              key={thread.id}
              className="rounded-2xl border border-subtle bg-surface p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink bg-lime text-xs font-bold text-ink"
                  >
                    {getInitials(thread.user.name)}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {thread.user.name}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDateTimeId(thread.createdAt)}
                    </p>
                  </div>
                </div>
                <Badge
                  variant={thread.isAnsweredByAdmin ? "success" : "warning"}
                >
                  {thread.isAnsweredByAdmin
                    ? "Sudah dijawab"
                    : "Menunggu jawaban"}
                </Badge>
              </div>

              <p className="mt-4 whitespace-pre-line text-sm text-ink">
                {thread.content}
              </p>

              {thread.replies.length > 0 && (
                <div className="mt-4 space-y-3 border-t border-subtle pt-4">
                  {thread.replies.map((reply) => (
                    <div
                      key={reply.id}
                      className={cn(
                        "rounded-xl border p-3.5",
                        reply.isAdminReply
                          ? "border-ink bg-surface"
                          : "border-subtle bg-cream",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-ink">
                          {reply.user.name}
                        </p>
                        {reply.isAdminReply && (
                          <Badge variant="dark">Admin</Badge>
                        )}
                        <span className="text-xs text-muted">
                          {formatDateTimeId(reply.createdAt)}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm text-ink">
                        {reply.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <ForumReplyForm
                threadId={thread.id}
                studentName={thread.user.name}
              />
            </article>
          ))
        )}
      </div>
    </div>
  );
}
