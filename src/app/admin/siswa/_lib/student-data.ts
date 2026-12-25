import { prisma } from "@/lib/db";
import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  isQuizScorePassing,
} from "@/lib/learning-rules";

const PAID_STATUSES = new Set([
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
]);

export interface StudentQuizBestScore {
  materialId: string;
  title: string;
  bestScore: number | null;
  requiredScore: number;
  passed: boolean;
}

export interface StudentEnrollmentSummary {
  id: string;
  courseId: string;
  courseTitle: string;
  courseCategory: string;
  courseSlug: string;
  status: "ACTIVE" | "REVOKED";
  progressPercent: number;
  completedAt: Date | null;
  resetAt: Date | null;
  createdAt: Date;
  lastAccessedAt: Date | null;
  completedMaterials: number;
  totalMaterials: number;
  quizBestScores: StudentQuizBestScore[];
  eligibility: {
    materialsCompleted: boolean;
    eligible: boolean;
    incompleteQuizzes: StudentQuizBestScore[];
  };
}

export interface StudentTimelineEvent {
  label: string;
  date: Date;
  detail?: string;
}

export interface StudentOverview {
  student: {
    id: string;
    code: string;
    name: string;
    email: string;
    phone: string | null;
    city: string | null;
    status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
    emailVerified: boolean;
    createdAt: Date;
    lastActiveAt: Date | null;
  };
  enrollments: StudentEnrollmentSummary[];
  orders: Array<{
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: number;
    createdAt: Date;
    verifiedAt: Date | null;
    productTitle: string;
  }>;
  stats: {
    activeClasses: number;
    completedClasses: number;
    totalOrders: number;
    totalSpent: number;
  };
  timeline: StudentTimelineEvent[];
}

export function enrollmentDisplayStatus(enrollment: {
  status: string;
  progressPercent: number;
}) {
  if (enrollment.status === "REVOKED") {
    return "REVOKED";
  }
  if (enrollment.progressPercent >= 100) {
    return "COMPLETED";
  }
  return "ACTIVE";
}

export async function getStudentOverview(
  id: string,
): Promise<StudentOverview | null> {
  const student = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      email: true,
      phone: true,
      city: true,
      role: true,
      status: true,
      emailVerified: true,
      createdAt: true,
      lastActiveAt: true,
      enrollments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          courseId: true,
          status: true,
          progressPercent: true,
          completedAt: true,
          resetAt: true,
          createdAt: true,
          lastAccessedAt: true,
          course: {
            select: { title: true, category: true, slug: true },
          },
          materialProgresses: {
            where: { isCompleted: true },
            select: { materialId: true },
          },
        },
      },
      orders: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          totalAmount: true,
          createdAt: true,
          verifiedAt: true,
          course: { select: { title: true } },
          package: { select: { title: true } },
        },
      },
    },
  });

  if (!student || student.role !== "STUDENT") {
    return null;
  }

  const courseIds = Array.from(
    new Set(student.enrollments.map((enrollment) => enrollment.courseId)),
  );

  const materials =
    courseIds.length > 0
      ? await prisma.material.findMany({
          where: { chapter: { courseId: { in: courseIds } } },
          select: {
            id: true,
            title: true,
            type: true,
            order: true,
            quizVersion: true,
            chapter: {
              select: { courseId: true, order: true },
            },
            _count: { select: { quizQuestions: true } },
          },
        })
      : [];

  const materialsByCourse = new Map<
    string,
    Array<{
      id: string;
      title: string;
      type: string;
      order: number;
      quizVersion: number;
      chapterOrder: number;
      quizQuestionCount: number;
    }>
  >();
  for (const material of materials) {
    const courseId = material.chapter.courseId;
    const list = materialsByCourse.get(courseId) ?? [];
    list.push({
      id: material.id,
      title: material.title,
      type: material.type,
      order: material.order,
      quizVersion: material.quizVersion,
      chapterOrder: material.chapter.order,
      quizQuestionCount: material._count.quizQuestions,
    });
    materialsByCourse.set(courseId, list);
  }

  const requiredMaterialsByCourse = new Map(
    Array.from(materialsByCourse.entries()).map(([courseId, items]) => [
      courseId,
      items.filter(
        (material) =>
          material.type !== "QUIZ" || material.quizQuestionCount > 0,
      ),
    ]),
  );
  const quizMaterialIds = Array.from(requiredMaterialsByCourse.values())
    .flat()
    .filter((material) => material.type === "QUIZ")
    .map((material) => material.id);
  const quizAttempts =
    quizMaterialIds.length > 0
      ? await prisma.quizAttempt.findMany({
          where: {
            userId: student.id,
            materialId: { in: quizMaterialIds },
          },
          select: {
            materialId: true,
            scorePercent: true,
            quizVersion: true,
            createdAt: true,
          },
        })
      : [];

  const enrollments: StudentEnrollmentSummary[] = student.enrollments.map(
    (enrollment) => {
      const requiredMaterials =
        requiredMaterialsByCourse.get(enrollment.courseId) ?? [];
      const completedSet = new Set(
        enrollment.materialProgresses.map((progress) => progress.materialId),
      );
      const totalMaterials = requiredMaterials.length;
      const completedMaterials = requiredMaterials.filter((material) =>
        completedSet.has(material.id),
      ).length;
      const progressPercent =
        totalMaterials > 0
          ? Math.min(
              100,
              Math.round((completedMaterials / totalMaterials) * 100),
            )
          : 0;
      const quizMaterials = requiredMaterials
        .filter((material) => material.type === "QUIZ")
        .sort(
          (a, b) => a.chapterOrder - b.chapterOrder || a.order - b.order,
        );
      const quizBestScores: StudentQuizBestScore[] = quizMaterials.map(
        (material) => {
          let bestScore: number | null = null;
          for (const attempt of quizAttempts) {
            if (
              attempt.materialId !== material.id ||
              attempt.quizVersion !== material.quizVersion
            ) {
              continue;
            }
            if (enrollment.resetAt && attempt.createdAt < enrollment.resetAt) {
              continue;
            }
            if (bestScore === null || attempt.scorePercent > bestScore) {
              bestScore = attempt.scorePercent;
            }
          }
          return {
            materialId: material.id,
            title: material.title,
            bestScore,
            requiredScore: CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
            passed: bestScore !== null && isQuizScorePassing(bestScore),
          };
        },
      );
      const incompleteQuizzes = quizBestScores.filter((quiz) => !quiz.passed);
      const materialsCompleted =
        totalMaterials > 0 && completedMaterials === totalMaterials;

      return {
        id: enrollment.id,
        courseId: enrollment.courseId,
        courseTitle: enrollment.course.title,
        courseCategory: enrollment.course.category,
        courseSlug: enrollment.course.slug,
        status: enrollment.status,
        progressPercent,
        completedAt: enrollment.completedAt,
        resetAt: enrollment.resetAt,
        createdAt: enrollment.createdAt,
        lastAccessedAt: enrollment.lastAccessedAt,
        completedMaterials,
        totalMaterials,
        quizBestScores,
        eligibility: {
          materialsCompleted,
          eligible: materialsCompleted && incompleteQuizzes.length === 0,
          incompleteQuizzes,
        },
      };
    },
  );

  const orders = student.orders.map((order) => ({
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    status: order.status,
    totalAmount: order.totalAmount,
    createdAt: order.createdAt,
    verifiedAt: order.verifiedAt,
    productTitle:
      order.course?.title ?? order.package?.title ?? "Produk tidak tersedia",
  }));

  const activeClasses = enrollments.filter(
    (enrollment) => enrollmentDisplayStatus(enrollment) === "ACTIVE",
  ).length;
  const completedClasses = enrollments.filter(
    (enrollment) => enrollmentDisplayStatus(enrollment) === "COMPLETED",
  ).length;
  const totalSpent = orders.reduce(
    (sum, order) =>
      PAID_STATUSES.has(order.status) ? sum + order.totalAmount : sum,
    0,
  );

  const timeline: StudentTimelineEvent[] = [
    {
      label: "Akun dibuat",
      date: student.createdAt,
    },
    ...orders.map((order) => ({
      label:
        order.status === "REJECTED"
          ? `Pembayaran ${order.invoiceNumber} ditolak`
          : order.verifiedAt
            ? `Pembayaran ${order.invoiceNumber} disetujui`
            : `Pesanan ${order.invoiceNumber} dibuat`,
      date: order.verifiedAt ?? order.createdAt,
      detail: order.productTitle,
    })),
    ...enrollments.map((enrollment) => ({
      label: `Terdaftar di ${enrollment.courseTitle}`,
      date: enrollment.createdAt,
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 5);

  return {
    student: {
      id: student.id,
      code: student.code,
      name: student.name,
      email: student.email,
      phone: student.phone,
      city: student.city,
      status: student.status,
      emailVerified: student.emailVerified,
      createdAt: student.createdAt,
      lastActiveAt: student.lastActiveAt,
    },
    enrollments,
    orders,
    stats: {
      activeClasses,
      completedClasses,
      totalOrders: orders.length,
      totalSpent,
    },
    timeline,
  };
}
