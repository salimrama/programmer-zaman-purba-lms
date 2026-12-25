import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { sendTemplateEmail } from "@/lib/mailer";
import { generateCertificateCode } from "@/lib/sequence";
import {
  buildCertificateMetadataSnapshot,
  buildCertificateTemplateSnapshot,
  saveCertificateImagePng,
} from "@/lib/pdf/certificate";
import { deleteStorageFile } from "@/lib/storage";
import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  isQuizScorePassing,
} from "@/lib/learning-rules";
import { ApiError, isUniqueConstraintError } from "./errors";
import { withCertificateRenderSlot } from "./certificate-render-queue";

export interface MaterialAccessContext {
  material: {
    id: string;
    title: string;
    type: "VIDEO" | "ARTICLE" | "QUIZ" | "SLIDE";
    quizVersion: number;
    chapterId: string;
    chapterTitle: string;
    courseId: string;
    courseSlug: string;
    courseTitle: string;
  };
  enrollment: {
    id: string;
    userId: string;
    courseId: string;
    progressPercent: number;
    completedAt: Date | null;
  };
  materialIndex: number;
  totalMaterials: number;
}

export interface CompleteMaterialResult {
  materialId: string;
  newlyCompleted: boolean;
  progressPercent: number;
  completedMaterials: number;
  totalMaterials: number;
  completedAt: Date | null;
  courseId: string;
  courseSlug: string;
  certificate: {
    certificateCode: string;
    pdfPath: string;
  } | null;
  certificateWarning: string | null;
}

export interface QuizScoreRequirement {
  materialId: string;
  title: string;
  bestScore: number | null;
  requiredScore: number;
  passed: boolean;
}

export interface CertificateEligibility {
  materialsCompleted: boolean;
  totalMaterials: number;
  completedMaterials: number;
  progressPercent: number;
  quizzes: QuizScoreRequirement[];
  incompleteQuizzes: QuizScoreRequirement[];
  eligible: boolean;
}

// Materi kuis lama tanpa soal tidak dapat dikerjakan; karenanya tidak
// dihitung sebagai syarat progres maupun skor agar kelas tidak macet permanen.
export const REQUIRED_MATERIAL_WHERE = {
  OR: [{ type: { not: "QUIZ" } }, { quizQuestions: { some: {} } }],
} satisfies Prisma.MaterialWhereInput;

export async function getCertificateEligibility(
  db: Prisma.TransactionClient,
  input: {
    userId: string;
    courseId: string;
    enrollmentId: string;
    resetAt?: Date | null;
  },
): Promise<CertificateEligibility> {
  const requiredMaterials = await db.material.findMany({
    where: {
      chapter: {
        courseId: input.courseId,
      },
      ...REQUIRED_MATERIAL_WHERE,
    },
    select: {
      id: true,
      title: true,
      type: true,
      order: true,
      quizVersion: true,
      chapter: {
        select: {
          order: true,
        },
      },
    },
  });
  const requiredMaterialIds = requiredMaterials.map((material) => material.id);
  const totalMaterials = requiredMaterials.length;
  const completedMaterials =
    requiredMaterialIds.length > 0
      ? await db.materialProgress.count({
          where: {
            enrollmentId: input.enrollmentId,
            isCompleted: true,
            materialId: { in: requiredMaterialIds },
          },
        })
      : 0;

  let resetAt = input.resetAt;
  if (resetAt === undefined) {
    const enrollment = await db.enrollment.findUnique({
      where: { id: input.enrollmentId },
      select: { resetAt: true },
    });
    resetAt = enrollment?.resetAt ?? null;
  }

  const quizMaterials = requiredMaterials.filter(
    (material) => material.type === "QUIZ",
  );
  const quizMaterialIds = quizMaterials.map((material) => material.id);
  const attempts =
    quizMaterialIds.length > 0
      ? await db.quizAttempt.findMany({
          where: {
            userId: input.userId,
            materialId: { in: quizMaterialIds },
            ...(resetAt ? { createdAt: { gte: resetAt } } : {}),
          },
          select: {
            materialId: true,
            scorePercent: true,
            quizVersion: true,
          },
        })
      : [];

  const quizVersionByMaterial = new Map(
    quizMaterials.map((material) => [material.id, material.quizVersion]),
  );
  const bestScoreByMaterial = new Map<string, number>();
  for (const attempt of attempts) {
    const currentVersion = quizVersionByMaterial.get(attempt.materialId);
    if (
      currentVersion === undefined ||
      attempt.quizVersion !== currentVersion
    ) {
      continue;
    }
    const previousBest = bestScoreByMaterial.get(attempt.materialId);
    if (previousBest === undefined || attempt.scorePercent > previousBest) {
      bestScoreByMaterial.set(attempt.materialId, attempt.scorePercent);
    }
  }

  const sortedQuizMaterials = [...quizMaterials].sort(
    (a, b) => a.chapter.order - b.chapter.order || a.order - b.order,
  );
  const quizzes: QuizScoreRequirement[] = sortedQuizMaterials.map(
    (material) => {
      const bestScore = bestScoreByMaterial.get(material.id) ?? null;
      return {
        materialId: material.id,
        title: material.title,
        bestScore,
        requiredScore: CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
        passed: bestScore !== null && isQuizScorePassing(bestScore),
      };
    },
  );
  const incompleteQuizzes = quizzes.filter((quiz) => !quiz.passed);
  const materialsCompleted =
    totalMaterials > 0 && completedMaterials === totalMaterials;
  const progressPercent =
    totalMaterials > 0
      ? Math.min(100, Math.round((completedMaterials / totalMaterials) * 100))
      : 0;

  return {
    materialsCompleted,
    totalMaterials,
    completedMaterials,
    progressPercent,
    quizzes,
    incompleteQuizzes,
    eligible: materialsCompleted && incompleteQuizzes.length === 0,
  };
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export async function assertMaterialAccessible(
  userId: string,
  materialId: string,
): Promise<MaterialAccessContext> {
  const material = await prisma.material.findUnique({
    where: { id: materialId },
    select: {
      id: true,
      title: true,
      type: true,
      quizVersion: true,
      chapterId: true,
      chapter: {
        select: {
          title: true,
          courseId: true,
          course: {
            select: {
              slug: true,
              title: true,
              chapters: {
                orderBy: { order: "asc" },
                select: {
                  materials: {
                    orderBy: { order: "asc" },
                    select: {
                      id: true,
                      type: true,
                      _count: { select: { quizQuestions: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!material) {
    throw new ApiError("Materi tidak ditemukan", 404);
  }

  const courseId = material.chapter.courseId;
  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_courseId: {
        userId,
        courseId,
      },
    },
    select: {
      id: true,
      userId: true,
      courseId: true,
      status: true,
      progressPercent: true,
      completedAt: true,
    },
  });

  if (!enrollment || enrollment.status !== "ACTIVE") {
    throw new ApiError("Kamu tidak memiliki akses aktif ke kelas ini", 403);
  }

  const flatMaterials = material.chapter.course.chapters.flatMap((chapter) =>
    chapter.materials.map((item) => ({
      id: item.id,
      isRequired: !(
        item.type === "QUIZ" && item._count.quizQuestions === 0
      ),
    })),
  );
  const materialIndex = flatMaterials.findIndex(
    (item) => item.id === material.id,
  );
  const totalMaterials = flatMaterials.filter((item) => item.isRequired).length;
  let previousRequiredId: string | null = null;
  for (let index = materialIndex - 1; index >= 0; index -= 1) {
    if (flatMaterials[index]?.isRequired) {
      previousRequiredId = flatMaterials[index].id;
      break;
    }
  }

  if (previousRequiredId) {
    const previousProgress = await prisma.materialProgress.findUnique({
      where: {
        enrollmentId_materialId: {
          enrollmentId: enrollment.id,
          materialId: previousRequiredId,
        },
      },
      select: { isCompleted: true },
    });

    if (!previousProgress?.isCompleted) {
      throw new ApiError(
        "Materi ini masih terkunci. Selesaikan materi sebelumnya terlebih dahulu.",
        403,
      );
    }
  }

  return {
    material: {
      id: material.id,
      title: material.title,
      type: material.type,
      quizVersion: material.quizVersion,
      chapterId: material.chapterId,
      chapterTitle: material.chapter.title,
      courseId,
      courseSlug: material.chapter.course.slug,
      courseTitle: material.chapter.course.title,
    },
    enrollment: {
      id: enrollment.id,
      userId: enrollment.userId,
      courseId: enrollment.courseId,
      progressPercent: enrollment.progressPercent,
      completedAt: enrollment.completedAt,
    },
    materialIndex,
    totalMaterials,
  };
}

export async function recalculateEnrollmentProgress(
  tx: Prisma.TransactionClient,
  enrollmentId: string,
) {
  const enrollment = await tx.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      courseId: true,
      completedAt: true,
    },
  });

  if (!enrollment) {
    throw new ApiError("Data akses kelas tidak ditemukan", 404);
  }

  const requiredMaterials = await tx.material.findMany({
    where: {
      chapter: {
        courseId: enrollment.courseId,
      },
      ...REQUIRED_MATERIAL_WHERE,
    },
    select: { id: true },
  });
  const requiredMaterialIds = requiredMaterials.map((material) => material.id);
  const totalMaterials = requiredMaterialIds.length;
  const completedMaterials =
    requiredMaterialIds.length > 0
      ? await tx.materialProgress.count({
          where: {
            enrollmentId: enrollment.id,
            isCompleted: true,
            materialId: { in: requiredMaterialIds },
          },
        })
      : 0;

  const progressPercent =
    totalMaterials > 0
      ? Math.min(100, Math.round((completedMaterials / totalMaterials) * 100))
      : 0;

  const completedAt =
    progressPercent === 100 && totalMaterials > 0
      ? (enrollment.completedAt ?? new Date())
      : enrollment.completedAt;

  const updated = await tx.enrollment.update({
    where: { id: enrollment.id },
    data: {
      progressPercent,
      completedAt,
      lastAccessedAt: new Date(),
    },
    select: {
      progressPercent: true,
      completedAt: true,
    },
  });

  return {
    progressPercent: updated.progressPercent,
    completedMaterials,
    totalMaterials,
    completedAt: updated.completedAt,
  };
}

export async function recalculateCourseEnrollments(
  tx: Prisma.TransactionClient,
  courseId: string,
): Promise<{ updated: number; totalMaterials: number }> {
  const requiredMaterials = await tx.material.findMany({
    where: {
      chapter: {
        courseId,
      },
      ...REQUIRED_MATERIAL_WHERE,
    },
    select: { id: true },
  });
  const requiredMaterialIds = requiredMaterials.map((material) => material.id);
  const totalMaterials = requiredMaterialIds.length;
  const enrollments = await tx.enrollment.findMany({
    where: { courseId },
    select: { id: true, completedAt: true },
  });
  if (enrollments.length === 0) {
    return { updated: 0, totalMaterials };
  }

  const completedGroups =
    requiredMaterialIds.length > 0
      ? await tx.materialProgress.groupBy({
          by: ["enrollmentId"],
          where: {
            enrollmentId: { in: enrollments.map((enrollment) => enrollment.id) },
            isCompleted: true,
            materialId: { in: requiredMaterialIds },
          },
          _count: { _all: true },
        })
      : [];
  const completedByEnrollment = new Map(
    completedGroups.map((group) => [group.enrollmentId, group._count._all]),
  );
  const completedAtFallback = new Date();

  for (const enrollment of enrollments) {
    const completedMaterials = completedByEnrollment.get(enrollment.id) ?? 0;
    const progressPercent =
      totalMaterials > 0
        ? Math.min(100, Math.round((completedMaterials / totalMaterials) * 100))
        : 0;
    const completedAt =
      progressPercent === 100 && totalMaterials > 0
        ? (enrollment.completedAt ?? completedAtFallback)
        : enrollment.completedAt;
    await tx.enrollment.update({
      where: { id: enrollment.id },
      data: {
        progressPercent,
        completedAt,
      },
    });
  }

  return { updated: enrollments.length, totalMaterials };
}

const CERTIFICATE_RECORD_SELECT = {
  id: true,
  certificateCode: true,
  pdfPath: true,
  imagePath: true,
  mimeType: true,
  issuedAt: true,
  userId: true,
  courseId: true,
} satisfies Prisma.CertificateSelect;

type CertificateRecord = Prisma.CertificateGetPayload<{
  select: typeof CERTIFICATE_RECORD_SELECT;
}>;

type LearningDbClient = Prisma.TransactionClient | typeof prisma;

const CERTIFICATE_TX_OPTIONS = {
  timeout: 15_000,
  maxWait: 5_000,
} as const;

async function findActiveCertificate(
  client: LearningDbClient,
  userId: string,
  courseId: string,
) {
  return client.certificate.findFirst({
    where: {
      userId,
      courseId,
      revokedAt: null,
    },
    orderBy: { issuedAt: "desc" },
    select: CERTIFICATE_RECORD_SELECT,
  });
}

async function sendCertificateEmailSafe(input: {
  recipient: string;
  studentName: string;
  courseTitle: string;
  certificateCode: string;
}) {
  try {
    await sendTemplateEmail("certificate_issued", input.recipient, {
      studentName: input.studentName,
      courseTitle: input.courseTitle,
      certificateCode: input.certificateCode,
    });
  } catch (error) {
    console.error("Gagal mengirim email sertifikat:", error);
  }
}

export async function issueCertificateIfMissing(
  userId: string,
  courseId: string,
  enrollmentId: string,
): Promise<{
  issued: boolean;
  certificate: CertificateRecord;
}> {
  const prepared = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "enrollment" WHERE id = ${enrollmentId} FOR UPDATE
      `;

      const enrollment = await tx.enrollment.findUnique({
        where: { id: enrollmentId },
        select: {
          id: true,
          userId: true,
          courseId: true,
          status: true,
          completedAt: true,
          resetAt: true,
        },
      });

      if (
        !enrollment ||
        enrollment.userId !== userId ||
        enrollment.courseId !== courseId
      ) {
        throw new ApiError("Data kelulusan tidak ditemukan", 404);
      }
      if (enrollment.status !== "ACTIVE") {
        throw new ApiError(
          "Kamu tidak memiliki akses aktif ke kelas ini",
          403,
        );
      }

      const existing = await findActiveCertificate(tx, userId, courseId);
      if (existing) {
        return { kind: "existing" as const, certificate: existing };
      }

      const course = await tx.course.findUnique({
        where: { id: courseId },
        select: {
          id: true,
          slug: true,
          title: true,
          certPrefix: true,
          hasCertificateTemplate: true,
          certificateTemplate: {
            select: {
              id: true,
              name: true,
              bgImagePath: true,
              bgWidth: true,
              bgHeight: true,
              layoutConfig: true,
            },
          },
        },
      });
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
        },
      });

      if (!course || !user) {
        throw new ApiError("Data kelulusan tidak ditemukan", 404);
      }

      const eligibility = await getCertificateEligibility(tx, {
        userId,
        courseId,
        enrollmentId: enrollment.id,
        resetAt: enrollment.resetAt,
      });

      if (!eligibility.materialsCompleted) {
        throw new ApiError(
          "Kelas belum selesai 100%. Selesaikan seluruh materi sebelum mengklaim sertifikat.",
          400,
        );
      }

      if (eligibility.incompleteQuizzes.length > 0) {
        const details = eligibility.incompleteQuizzes
          .map((quiz) =>
            quiz.bestScore === null
              ? `${quiz.title} (belum dikerjakan)`
              : `${quiz.title} (${quiz.bestScore}%)`,
          )
          .join(", ");
        throw new ApiError(
          `Skor kuis belum memenuhi syarat sertifikat. Nilai terbaik setiap kuis minimal ${CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%. Kuis yang belum memenuhi target: ${details}.`,
          403,
        );
      }

      if (!course.hasCertificateTemplate) {
        throw new ApiError(
          "Template sertifikat kelas belum disiapkan admin",
          400,
        );
      }

      const issuedAt = new Date();
      const certPrefix = course.certPrefix.trim() || "PZP-KLS";
      const certificateCode = await generateCertificateCode(certPrefix, { tx });
      const templateSnapshot = course.certificateTemplate
        ? buildCertificateTemplateSnapshot(course.certificateTemplate)
        : null;
      const metadataSnapshot = buildCertificateMetadataSnapshot({
        studentName: user.name,
        courseTitle: course.title,
        certificateCode,
        issuedAt,
      });

      return {
        kind: "ready" as const,
        issuedAt,
        certificateCode,
        certificateTemplate: course.certificateTemplate ?? null,
        certificateTemplateId: course.certificateTemplate?.id ?? null,
        templateSnapshot,
        metadataSnapshot,
        completionSnapshot: {
          userId,
          courseId,
          enrollmentId: enrollment.id,
          courseTitle: course.title,
          courseSlug: course.slug,
          studentName: user.name,
          studentEmail: user.email,
        },
      };
    },
    CERTIFICATE_TX_OPTIONS,
  );

  if (prepared.kind === "existing") {
    return { issued: false, certificate: prepared.certificate };
  }

  let savedFilePath: string | null = null;
  try {
    const saved = await withCertificateRenderSlot(() =>
      saveCertificateImagePng({
        studentName: prepared.completionSnapshot.studentName,
        courseTitle: prepared.completionSnapshot.courseTitle,
        certificateCode: prepared.certificateCode,
        issuedAt: prepared.issuedAt,
        template: prepared.certificateTemplate,
      }),
    );
    savedFilePath = saved.imagePath;

    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT id FROM "enrollment" WHERE id = ${enrollmentId} FOR UPDATE
        `;

        const enrollment = await tx.enrollment.findUnique({
          where: { id: enrollmentId },
          select: {
            id: true,
            userId: true,
            courseId: true,
            status: true,
            completedAt: true,
          },
        });

        if (
          !enrollment ||
          enrollment.userId !== userId ||
          enrollment.courseId !== courseId
        ) {
          throw new ApiError("Data kelulusan tidak ditemukan", 404);
        }
        if (enrollment.status !== "ACTIVE") {
          throw new ApiError(
            "Kamu tidak memiliki akses aktif ke kelas ini",
            403,
          );
        }

        const existing = await findActiveCertificate(tx, userId, courseId);
        if (existing) {
          return { kind: "existing" as const, certificate: existing };
        }

        const certificate = await tx.certificate.create({
          data: {
            certificateCode: prepared.certificateCode,
            userId,
            courseId,
            pdfPath: saved.pdfPath,
            imagePath: saved.imagePath,
            mimeType: saved.mimeType,
            issuedAt: prepared.issuedAt,
            activeKey: `${userId}:${courseId}`,
            certificateTemplateId: prepared.certificateTemplateId,
            templateSnapshot: prepared.templateSnapshot
              ? (prepared.templateSnapshot as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
            metadataSnapshot:
              prepared.metadataSnapshot as unknown as Prisma.InputJsonValue,
            archiveHistory: [] as unknown as Prisma.InputJsonValue,
          },
          select: CERTIFICATE_RECORD_SELECT,
        });

        if (!enrollment.completedAt) {
          await tx.enrollment.update({
            where: { id: enrollment.id },
            data: { completedAt: prepared.issuedAt },
          });
        }

        await tx.notification.create({
          data: {
            userId,
            title: "Sertifikat kelulusan sudah terbit",
            message: `Selamat! Sertifikat untuk kelas ${prepared.completionSnapshot.courseTitle} sudah bisa diunduh.`,
            link: `/belajar/${prepared.completionSnapshot.courseSlug}/selesai`,
          },
        });

        return { kind: "created" as const, certificate };
      },
      CERTIFICATE_TX_OPTIONS,
    );

    if (result.kind === "existing") {
      await deleteStorageFile(savedFilePath).catch((cleanupError) => {
        console.error(
          "Gagal membersihkan berkas sertifikat yatim:",
          cleanupError,
        );
      });
      savedFilePath = null;
      return { issued: false, certificate: result.certificate };
    }

    savedFilePath = null;
    await sendCertificateEmailSafe({
      recipient: prepared.completionSnapshot.studentEmail,
      studentName: prepared.completionSnapshot.studentName,
      courseTitle: prepared.completionSnapshot.courseTitle,
      certificateCode: prepared.certificateCode,
    });
    return { issued: true, certificate: result.certificate };
  } catch (error) {
    if (savedFilePath) {
      await deleteStorageFile(savedFilePath).catch((cleanupError) => {
        console.error(
          "Gagal membersihkan berkas sertifikat yatim:",
          cleanupError,
        );
      });
    }
    if (isUniqueConstraintError(error)) {
      const existing = await findActiveCertificate(prisma, userId, courseId);
      if (existing) {
        return { issued: false, certificate: existing };
      }
    }
    throw error;
  }
}

export interface MaterialCompletionProgress {
  newlyCompleted: boolean;
  progressPercent: number;
  completedMaterials: number;
  totalMaterials: number;
  completedAt: Date | null;
}

export async function completeMaterialProgressInTransaction(
  tx: Prisma.TransactionClient,
  enrollmentId: string,
  materialId: string,
): Promise<MaterialCompletionProgress> {
  await tx.$queryRaw`
    SELECT id FROM "enrollment" WHERE id = ${enrollmentId} FOR UPDATE
  `;

  const existingProgress = await tx.materialProgress.findUnique({
    where: {
      enrollmentId_materialId: {
        enrollmentId,
        materialId,
      },
    },
    select: { isCompleted: true },
  });

  let newlyCompleted = false;
  if (!existingProgress?.isCompleted) {
    const completedAt = new Date();
    await tx.materialProgress.upsert({
      where: {
        enrollmentId_materialId: {
          enrollmentId,
          materialId,
        },
      },
      create: {
        enrollmentId,
        materialId,
        isCompleted: true,
        completedAt,
      },
      update: {
        isCompleted: true,
        completedAt,
      },
    });
    newlyCompleted = true;
  }

  const progress = await recalculateEnrollmentProgress(tx, enrollmentId);

  return {
    newlyCompleted,
    ...progress,
  };
}

export async function resolveCompletionCertificate(input: {
  userId: string;
  courseId: string;
  enrollmentId: string;
  progressPercent: number;
}): Promise<{
  certificate: CompleteMaterialResult["certificate"];
  certificateWarning: string | null;
}> {
  if (input.progressPercent !== 100) {
    return { certificate: null, certificateWarning: null };
  }

  try {
    const result = await issueCertificateIfMissing(
      input.userId,
      input.courseId,
      input.enrollmentId,
    );
    return {
      certificate: {
        certificateCode: result.certificate.certificateCode,
        pdfPath: result.certificate.pdfPath,
      },
      certificateWarning: null,
    };
  } catch (error) {
    const certificateWarning =
      error instanceof Error
        ? error.message
        : "Sertifikat belum dapat dibuat. Coba lagi nanti.";
    console.error("Gagal menerbitkan sertifikat:", error);
    return { certificate: null, certificateWarning };
  }
}

export async function completeMaterial(
  userId: string,
  materialId: string,
  options: { allowQuiz?: boolean } = {},
): Promise<CompleteMaterialResult> {
  const context = await assertMaterialAccessible(userId, materialId);

  if (context.material.type === "QUIZ" && !options.allowQuiz) {
    throw new ApiError(
      "Materi kuis hanya dapat diselesaikan melalui pengiriman jawaban kuis",
      400,
    );
  }

  const progressResult = await prisma.$transaction(
    (tx) =>
      completeMaterialProgressInTransaction(
        tx,
        context.enrollment.id,
        materialId,
      ),
    CERTIFICATE_TX_OPTIONS,
  );

  const { certificate, certificateWarning } =
    await resolveCompletionCertificate({
      userId,
      courseId: context.material.courseId,
      enrollmentId: context.enrollment.id,
      progressPercent: progressResult.progressPercent,
    });

  return {
    materialId,
    newlyCompleted: progressResult.newlyCompleted,
    progressPercent: progressResult.progressPercent,
    completedMaterials: progressResult.completedMaterials,
    totalMaterials: progressResult.totalMaterials,
    completedAt: progressResult.completedAt,
    courseId: context.material.courseId,
    courseSlug: context.material.courseSlug,
    certificate,
    certificateWarning,
  };
}
