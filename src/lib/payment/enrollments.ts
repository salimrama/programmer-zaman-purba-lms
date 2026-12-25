import type { Prisma } from "@/generated/prisma/client";

export interface ActivateOrderEnrollmentsInput {
  tx: Prisma.TransactionClient;
  userId: string;
  courseIds: string[];
  orderId: string;
  now: Date;
}

export async function activateOrderEnrollments(
  input: ActivateOrderEnrollmentsInput,
): Promise<void> {
  const courseIds = Array.from(
    new Set(input.courseIds.filter((courseId) => courseId.trim().length > 0)),
  );
  if (courseIds.length === 0) {
    return;
  }

  const existingEnrollments = await input.tx.enrollment.findMany({
    where: {
      userId: input.userId,
      courseId: { in: courseIds },
    },
    select: { id: true, courseId: true, status: true, orderId: true },
  });
  const existingByCourseId = new Map(
    existingEnrollments.map((enrollment) => [
      enrollment.courseId,
      enrollment,
    ]),
  );

  const enrollmentsToCreate: Prisma.EnrollmentCreateManyInput[] = [];
  const enrollmentIdsToActivate: string[] = [];
  const enrollmentIdsToReset: string[] = [];
  const courseIdsToReset: string[] = [];

  for (const courseId of courseIds) {
    const existingEnrollment = existingByCourseId.get(courseId);
    if (!existingEnrollment) {
      enrollmentsToCreate.push({
        userId: input.userId,
        courseId,
        orderId: input.orderId,
        status: "ACTIVE",
      });
      continue;
    }

    if (existingEnrollment.status === "REVOKED") {
      enrollmentIdsToReset.push(existingEnrollment.id);
      courseIdsToReset.push(courseId);
      continue;
    }

    const keepPreviousOrder = Boolean(existingEnrollment.orderId);
    if (!keepPreviousOrder) {
      enrollmentIdsToActivate.push(existingEnrollment.id);
    }
  }

  if (enrollmentsToCreate.length > 0) {
    await input.tx.enrollment.createMany({ data: enrollmentsToCreate });
  }

  if (enrollmentIdsToActivate.length > 0) {
    await input.tx.enrollment.updateMany({
      where: { id: { in: enrollmentIdsToActivate } },
      data: { status: "ACTIVE", orderId: input.orderId },
    });
  }

  if (enrollmentIdsToReset.length > 0) {
    await input.tx.enrollment.updateMany({
      where: { id: { in: enrollmentIdsToReset } },
      data: {
        status: "ACTIVE",
        orderId: input.orderId,
        progressPercent: 0,
        completedAt: null,
        resetAt: input.now,
      },
    });
    await input.tx.materialProgress.deleteMany({
      where: { enrollmentId: { in: enrollmentIdsToReset } },
    });
  }

  if (courseIdsToReset.length > 0) {
    await input.tx.certificate.updateMany({
      where: {
        userId: input.userId,
        courseId: { in: courseIdsToReset },
        revokedAt: null,
      },
      data: { revokedAt: input.now, activeKey: null },
    });
  }
}
