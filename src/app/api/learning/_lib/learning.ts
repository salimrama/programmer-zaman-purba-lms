import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { sendTemplateEmail } from "@/lib/mailer";
import { generateCertificateCode } from "@/lib/sequence";
import { saveCertificateImagePng } from "@/lib/pdf/certificate";
import { deleteStorageFile } from "@/lib/storage";
import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  isQuizScorePassing,
} from "@/lib/learning-rules";
import { ApiError, isUniqueConstraintError } from "./errors";

export interface MaterialAccessContext {
  material: {
    id: string;
    title: string;
    type: "VIDEO" | "ARTICLE" | "QUIZ" | "SLIDE";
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

export async function getCertificateEligibility(
  db: Prisma.TransactionClient,
  input: {
    userId: string;
    courseId: string;
    enrollmentId: string;
  },
): Promise<CertificateEligibility> {
  const [totalMaterials, completedMaterials, quizMaterials, attempts] =
    await Promise.all([
      db.material.count({
        where: {
          chapter: {
            courseId: input.courseId,
          },
        },
      }),
      db.materialProgress.count({
        where: {
          enrollmentId: input.enrollmentId,
          isCompleted: true,
          material: {
            chapter: {
              courseId: input.courseId,
            },
          },
        },
      }),
      db.material.findMany({
        where: {
          type: "QUIZ",
          chapter: {
            courseId: input.courseId,
          },
        },
        select: {
          id: true,
          title: true,
          order: true,
          chapter: {
            select: {
              order: true,
            },
          },
        },
      }),
      db.quizAttempt.findMany({
        where: {
          userId: input.userId,
          material: {
            chapter: {
              courseId: input.courseId,
            },
          },
        },
        select: {
          materialId: true,
          scorePercent: true,
        },
      }),
    ]);

  const bestScoreByMaterial = new Map<string, number>();
  for (const attempt of attempts) {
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
                    select: { id: true },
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

  const flatMaterialIds = material.chapter.course.chapters.flatMap((chapter) =>
    chapter.materials.map((item) => item.id),
  );
  const materialIndex = flatMaterialIds.indexOf(material.id);
  const totalMaterials = flatMaterialIds.length;

  if (materialIndex > 0) {
    const previousMaterialId = flatMaterialIds[materialIndex - 1];
    const previousProgress = await prisma.materialProgress.findUnique({
      where: {
        enrollmentId_materialId: {
          enrollmentId: enrollment.id,
          materialId: previousMaterialId,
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

  const [totalMaterials, completedMaterials] = await Promise.all([
    tx.material.count({
      where: {
        chapter: {
          courseId: enrollment.courseId,
        },
      },
    }),
    tx.materialProgress.count({
      where: {
        enrollmentId: enrollment.id,
        isCompleted: true,
        material: {
          chapter: {
            courseId: enrollment.courseId,
          },
        },
      },
    }),
  ]);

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

interface CertificateRecord {
  id: string;
  certificateCode: string;
  pdfPath: string;
  imagePath: string | null;
  mimeType: string | null;
  issuedAt: Date;
  userId: string;
  courseId: string;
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
  let savedFilePath: string | null = null;
  const run = () =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "enrollment" WHERE id = ${enrollmentId} FOR UPDATE
      `;

      const existing = await tx.certificate.findUnique({
        where: {
          userId_courseId: {
            userId,
            courseId,
          },
        },
        select: {
          id: true,
          certificateCode: true,
          pdfPath: true,
          imagePath: true,
          mimeType: true,
          issuedAt: true,
          userId: true,
          courseId: true,
        },
      });

      if (existing) {
        return { issued: false, certificate: existing, email: null };
      }

      const [enrollment, course, user] = await Promise.all([
        tx.enrollment.findUnique({
          where: { id: enrollmentId },
          select: {
            id: true,
            progressPercent: true,
            completedAt: true,
          },
        }),
        tx.course.findUnique({
          where: { id: courseId },
          select: {
            id: true,
            slug: true,
            title: true,
            certPrefix: true,
            hasCertificateTemplate: true,
            certificateTemplate: {
              select: {
                bgImagePath: true,
                bgWidth: true,
                bgHeight: true,
                layoutConfig: true,
              },
            },
          },
        }),
        tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            name: true,
            email: true,
          },
        }),
      ]);

      if (!enrollment || !course || !user) {
        throw new ApiError("Data kelulusan tidak ditemukan", 404);
      }

      const eligibility = await getCertificateEligibility(tx, {
        userId,
        courseId,
        enrollmentId: enrollment.id,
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
      const saved = await saveCertificateImagePng({
        studentName: user.name,
        courseTitle: course.title,
        certificateCode,
        issuedAt,
        template: course.certificateTemplate ?? null,
      });
      savedFilePath = saved.imagePath;

      const certificate = await tx.certificate.create({
        data: {
          certificateCode,
          userId,
          courseId,
          pdfPath: saved.pdfPath,
          imagePath: saved.imagePath,
          mimeType: saved.mimeType,
          issuedAt,
        },
        select: {
          id: true,
          certificateCode: true,
          pdfPath: true,
          imagePath: true,
          mimeType: true,
          issuedAt: true,
          userId: true,
          courseId: true,
        },
      });

      if (!enrollment.completedAt) {
        await tx.enrollment.update({
          where: { id: enrollment.id },
          data: { completedAt: issuedAt },
        });
      }

      await tx.notification.create({
        data: {
          userId,
          title: "Sertifikat kelulusan sudah terbit",
          message: `Selamat! Sertifikat untuk kelas ${course.title} sudah bisa diunduh.`,
          link: `/belajar/${course.slug}/selesai`,
        },
      });

      return {
        issued: true,
        certificate,
        email: {
          recipient: user.email,
          studentName: user.name,
          courseTitle: course.title,
          certificateCode,
        },
      };
    });

  try {
    const result = await run();
    if (result.email) {
      await sendCertificateEmailSafe(result.email);
    }
    return { issued: result.issued, certificate: result.certificate };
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
      const existing = await prisma.certificate.findUnique({
        where: {
          userId_courseId: { userId, courseId },
        },
        select: {
          id: true,
          certificateCode: true,
          pdfPath: true,
          imagePath: true,
          mimeType: true,
          issuedAt: true,
          userId: true,
          courseId: true,
        },
      });
      if (existing) {
        return { issued: false, certificate: existing };
      }
    }
    throw error;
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

  const progressResult = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "enrollment" WHERE id = ${context.enrollment.id} FOR UPDATE
    `;

    const existingProgress = await tx.materialProgress.findUnique({
      where: {
        enrollmentId_materialId: {
          enrollmentId: context.enrollment.id,
          materialId,
        },
      },
      select: { isCompleted: true },
    });

    let newlyCompleted = false;
    if (!existingProgress?.isCompleted) {
      await tx.materialProgress.upsert({
        where: {
          enrollmentId_materialId: {
            enrollmentId: context.enrollment.id,
            materialId,
          },
        },
        create: {
          enrollmentId: context.enrollment.id,
          materialId,
          isCompleted: true,
          completedAt: new Date(),
        },
        update: {
          isCompleted: true,
          completedAt: new Date(),
        },
      });
      newlyCompleted = true;
    }

    const progress = await recalculateEnrollmentProgress(
      tx,
      context.enrollment.id,
    );

    return {
      newlyCompleted,
      ...progress,
    };
  });

  let certificate: CompleteMaterialResult["certificate"] = null;
  let certificateWarning: string | null = null;

  if (progressResult.progressPercent === 100) {
    try {
      const result = await issueCertificateIfMissing(
        userId,
        context.material.courseId,
        context.enrollment.id,
      );
      certificate = {
        certificateCode: result.certificate.certificateCode,
        pdfPath: result.certificate.pdfPath,
      };
    } catch (error) {
      certificateWarning =
        error instanceof Error
          ? error.message
          : "Sertifikat belum dapat dibuat. Coba lagi nanti.";
      console.error("Gagal menerbitkan sertifikat:", error);
    }
  }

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
