import type { Prisma } from "@/generated/prisma/client";

export function slugifyTitle(value: string) {
  const base = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "item";
}

type SlugClient = Prisma.TransactionClient;

export async function generateUniqueCourseSlug(
  tx: SlugClient,
  title: string,
) {
  const base = slugifyTitle(title);
  let candidate = base;
  let suffix = 2;
  for (;;) {
    const existing = await tx.course.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export async function generateUniquePackageSlug(
  tx: SlugClient,
  title: string,
) {
  const base = slugifyTitle(title);
  let candidate = base;
  let suffix = 2;
  for (;;) {
    const existing = await tx.bundlePackage.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}
