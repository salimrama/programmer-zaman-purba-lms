import { prisma } from "@/lib/db";

const PAID_STATUSES = new Set([
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
]);

export interface StudentEnrollmentSummary {
  id: string;
  courseId: string;
  courseTitle: string;
  courseCategory: string;
  courseSlug: string;
  status: "ACTIVE" | "REVOKED";
  progressPercent: number;
  completedAt: Date | null;
  createdAt: Date;
  lastAccessedAt: Date | null;
  completedMaterials: number;
  totalMaterials: number;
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
  completedAt: Date | null;
}) {
  if (enrollment.status === "REVOKED") {
    return "REVOKED";
  }
  if (enrollment.progressPercent >= 100 || enrollment.completedAt) {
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
          createdAt: true,
          lastAccessedAt: true,
          course: {
            select: { title: true, category: true, slug: true },
          },
          materialProgresses: {
            where: { isCompleted: true },
            select: { id: true },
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
          select: { chapter: { select: { courseId: true } } },
        })
      : [];

  const materialCountByCourse = new Map<string, number>();
  for (const material of materials) {
    const courseId = material.chapter.courseId;
    materialCountByCourse.set(
      courseId,
      (materialCountByCourse.get(courseId) ?? 0) + 1,
    );
  }

  const enrollments: StudentEnrollmentSummary[] = student.enrollments.map(
    (enrollment) => ({
      id: enrollment.id,
      courseId: enrollment.courseId,
      courseTitle: enrollment.course.title,
      courseCategory: enrollment.course.category,
      courseSlug: enrollment.course.slug,
      status: enrollment.status,
      progressPercent: enrollment.progressPercent,
      completedAt: enrollment.completedAt,
      createdAt: enrollment.createdAt,
      lastAccessedAt: enrollment.lastAccessedAt,
      completedMaterials: enrollment.materialProgresses.length,
      totalMaterials: materialCountByCourse.get(enrollment.courseId) ?? 0,
    }),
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
