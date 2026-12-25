import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notify";
import { ApiError } from "@/app/api/learning/_lib/errors";
import type {
  ForumReplyItem,
  ForumThreadItem,
} from "@/components/player/types";

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

export function isAdminRole(role: string | null | undefined) {
  return Boolean(role && ADMIN_ROLES.has(role));
}

export interface ForumMaterialAccess {
  id: string;
  title: string;
  isFreePreview: boolean;
  courseId: string;
  courseSlug: string;
}

export async function assertForumMaterialAccess(
  user: { id: string; role: string } | null,
  materialId: string,
): Promise<ForumMaterialAccess> {
  const material = await prisma.material.findUnique({
    where: { id: materialId },
    select: {
      id: true,
      title: true,
      isFreePreview: true,
      chapter: {
        select: {
          courseId: true,
          course: {
            select: { slug: true, status: true },
          },
        },
      },
    },
  });

  if (!material) {
    throw new ApiError("Materi tidak ditemukan", 404);
  }

  const isAdmin = user ? isAdminRole(user.role) : false;
  const isPublishedFreePreview =
    material.isFreePreview &&
    material.chapter.course.status === "PUBLISHED";
  let canAccess = isPublishedFreePreview || isAdmin;

  if (!canAccess) {
    if (!user) {
      throw new ApiError("Silakan masuk terlebih dahulu", 401);
    }
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: material.chapter.courseId,
        },
      },
      select: { status: true },
    });
    canAccess = enrollment?.status === "ACTIVE";
  }

  if (!canAccess) {
    throw new ApiError(
      "Kamu tidak memiliki akses ke diskusi materi ini",
      403,
    );
  }

  return {
    id: material.id,
    title: material.title,
    isFreePreview: material.isFreePreview,
    courseId: material.chapter.courseId,
    courseSlug: material.chapter.course.slug,
  };
}

interface ReplyShape {
  id: string;
  content: string;
  isAdminReply: boolean;
  createdAt: Date;
  user: {
    id: string;
    name: string;
  };
}

interface ThreadShape {
  id: string;
  content: string;
  likesCount: number;
  isAnsweredByAdmin: boolean;
  createdAt: Date;
  user: {
    id: string;
    name: string;
  };
  replies: ReplyShape[];
  likes?: Array<{ userId: string }>;
}

export function serializeReply(reply: ReplyShape): ForumReplyItem {
  return {
    id: reply.id,
    content: reply.content,
    isAdminReply: reply.isAdminReply,
    createdAt: reply.createdAt.toISOString(),
    user: {
      id: reply.user.id,
      name: reply.user.name,
    },
  };
}

export async function notifyForumReply(
  tx: Prisma.TransactionClient,
  input: {
    threadOwnerId: string;
    actorId: string;
    actorName: string;
    isAdminReply: boolean;
    materialTitle: string;
    materialId: string;
    courseSlug: string;
  },
) {
  if (input.threadOwnerId === input.actorId) {
    return null;
  }
  const link = `/belajar/${input.courseSlug}?materi=${input.materialId}`;
  if (input.isAdminReply) {
    return createNotification(
      {
        userId: input.threadOwnerId,
        title: "Admin membalas pertanyaanmu",
        message: `Tim admin membalas pertanyaanmu di materi ${input.materialTitle}.`,
        link,
      },
      tx,
    );
  }
  return createNotification(
    {
      userId: input.threadOwnerId,
      title: "Balasan baru di pertanyaanmu",
      message: `${input.actorName} membalas pertanyaanmu di materi ${input.materialTitle}.`,
      link,
    },
    tx,
  );
}

export function serializeThread(thread: ThreadShape): ForumThreadItem {
  return {
    id: thread.id,
    content: thread.content,
    likesCount: thread.likesCount,
    likedByMe: (thread.likes?.length ?? 0) > 0,
    isAnsweredByAdmin: thread.isAnsweredByAdmin,
    createdAt: thread.createdAt.toISOString(),
    user: {
      id: thread.user.id,
      name: thread.user.name,
    },
    replies: thread.replies.map(serializeReply),
  };
}
