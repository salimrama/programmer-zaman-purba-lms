export interface OrderCourseSnapshotRow {
  courseId: string;
  orderIndex?: number | null;
  titleSnapshot?: string | null;
  priceSnapshot?: number | null;
  course?: { title?: string | null } | null;
}

export interface OrderCourseSnapshotSource {
  orderCourses?: OrderCourseSnapshotRow[] | null;
  courseId?: string | null;
  course?: { id?: string | null; title?: string | null } | null;
  package?: {
    packageCourses?: Array<{
      courseId: string;
      order?: number | null;
      course?: { title?: string | null } | null;
    }> | null;
  } | null;
}

export interface ResolvedOrderCourse {
  courseId: string;
  title: string;
  orderIndex: number;
  priceSnapshot: number | null;
}

/**
 * Membaca snapshot kelas milik pesanan. Untuk pesanan lama yang belum memiliki
 * baris `OrderCourse`, fallback ke relasi `courseId` tunggal atau daftar
 * `package.packageCourses` saat ini agar data historis tetap dapat diproses.
 */
export function resolveOrderCourses(
  order: OrderCourseSnapshotSource,
): ResolvedOrderCourse[] {
  const snapshots = [...(order.orderCourses ?? [])].sort(
    (a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0),
  );

  if (snapshots.length > 0) {
    const resolved = new Map<string, ResolvedOrderCourse>();
    for (const row of snapshots) {
      if (!row.courseId || resolved.has(row.courseId)) {
        continue;
      }
      const title =
        row.titleSnapshot?.trim() || row.course?.title?.trim() || "Kelas";
      resolved.set(row.courseId, {
        courseId: row.courseId,
        title,
        orderIndex: row.orderIndex ?? resolved.size + 1,
        priceSnapshot:
          typeof row.priceSnapshot === "number" ? row.priceSnapshot : null,
      });
    }
    if (resolved.size > 0) {
      return Array.from(resolved.values());
    }
  }

  const fallbackCourseId = order.courseId ?? order.course?.id ?? null;
  if (fallbackCourseId) {
    return [
      {
        courseId: fallbackCourseId,
        title: order.course?.title?.trim() || "Kelas",
        orderIndex: 1,
        priceSnapshot: null,
      },
    ];
  }

  const packageCourses = [...(order.package?.packageCourses ?? [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );
  if (packageCourses.length === 0) {
    return [];
  }

  const resolved = new Map<string, ResolvedOrderCourse>();
  for (const item of packageCourses) {
    if (!item.courseId || resolved.has(item.courseId)) {
      continue;
    }
    resolved.set(item.courseId, {
      courseId: item.courseId,
      title: item.course?.title?.trim() || "Kelas",
      orderIndex: item.order ?? resolved.size + 1,
      priceSnapshot: null,
    });
  }
  return Array.from(resolved.values());
}

export function resolveOrderCourseIds(order: OrderCourseSnapshotSource): string[] {
  return resolveOrderCourses(order).map((course) => course.courseId);
}
