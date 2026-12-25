import assert from "node:assert/strict";
import {
  parseCouponTargetIds,
  validateCouponForProduct,
} from "../src/lib/payment/coupon";
import {
  computePackagePricing,
  effectiveCoursePrice,
} from "../src/lib/payment/package-pricing";
import {
  resolveOrderCourseIds,
  resolveOrderCourses,
} from "../src/lib/payment/order-courses";
import {
  BLOCKING_PENDING_ORDER_STATUSES,
  findOrderConflict,
} from "../src/lib/order-conflicts";
import { checkProductAccess } from "../src/lib/payment/access";
import {
  calculateRecommendedRefundPercent,
  formatProductLabel,
  getEffectiveOrderStatus,
  getOrderStatusMeta,
  getRefundEligibility,
  getRefundStatusMeta,
} from "../src/lib/payment/order-utils";

type CouponClient = NonNullable<
  Parameters<typeof validateCouponForProduct>[0]["client"]
>;
type ConflictClient = NonNullable<Parameters<typeof findOrderConflict>[2]>;
type AccessClient = NonNullable<Parameters<typeof checkProductAccess>[2]>;

const NOW = new Date("2026-06-15T10:00:00.000Z");

interface CouponFixture {
  id: string;
  promoCode: string;
  type: "PERCENT" | "NOMINAL";
  value: number;
  scope: "ALL" | "SPECIFIC_COURSES" | "SPECIFIC_PACKAGES";
  targetIds: unknown;
  minPurchase: number;
  validFrom: Date;
  validUntil: Date;
  maxUsage: number;
  usedCount: number;
  isActive: boolean;
}

function couponFixture(
  overrides: Partial<CouponFixture> = {},
): CouponFixture {
  return {
    id: "coupon-1",
    promoCode: "HEMAT20",
    type: "PERCENT",
    value: 20,
    scope: "ALL",
    targetIds: [],
    minPurchase: 0,
    validFrom: new Date("2026-06-01T00:00:00.000Z"),
    validUntil: new Date("2026-06-30T23:59:59.000Z"),
    maxUsage: 10,
    usedCount: 0,
    isActive: true,
    ...overrides,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function makeCouponClient(
  coupon: CouponFixture | null,
  quotaUsage = 0,
) {
  const state = {
    couponLookups: 0,
    orderCounts: 0,
    couponWhere: null as unknown,
    orderWhere: null as unknown,
  };
  const client = {
    coupon: {
      findFirst: async (args: unknown) => {
        state.couponLookups += 1;
        state.couponWhere =
          args && typeof args === "object"
            ? (args as { where?: unknown }).where
            : null;
        return coupon;
      },
    },
    order: {
      count: async (args: unknown) => {
        state.orderCounts += 1;
        state.orderWhere =
          args && typeof args === "object"
            ? (args as { where?: unknown }).where
            : null;
        return quotaUsage;
      },
    },
  } as unknown as CouponClient;
  return { client, state };
}

async function runCouponValidation(
  coupon: CouponFixture | null,
  input: Partial<
    Omit<Parameters<typeof validateCouponForProduct>[0], "client">
  > & { quotaUsage?: number } = {},
) {
  const { quotaUsage = 0, ...validationInput } = input;
  const { client, state } = makeCouponClient(coupon, quotaUsage);
  const result = await validateCouponForProduct({
    code: "hemat20",
    productType: "course",
    productId: "course-1",
    basePrice: 150_000,
    now: NOW,
    ...validationInput,
    client,
  });
  return { result, state };
}

function expectCouponInvalid(
  result: Awaited<ReturnType<typeof validateCouponForProduct>>,
  pattern: RegExp,
) {
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.match(result.error, pattern);
  }
}

async function testCouponRules() {
  assert.deepEqual(
    parseCouponTargetIds(["course-1", "", "   ", "course-2", 42, null]),
    ["course-1", "course-2"],
  );
  assert.deepEqual(parseCouponTargetIds(null), []);
  assert.deepEqual(parseCouponTargetIds("course-1"), []);

  {
    const { result, state } = await runCouponValidation(
      couponFixture(),
      { code: "   " },
    );
    expectCouponInvalid(result, /Kode kupon wajib diisi/);
    assert.equal(state.couponLookups, 0);
  }

  {
    const { result } = await runCouponValidation(null);
    expectCouponInvalid(result, /tidak ditemukan/);
  }

  {
    const { result } = await runCouponValidation(
      couponFixture({ isActive: false }),
    );
    expectCouponInvalid(result, /tidak aktif/);
  }

  {
    const { result } = await runCouponValidation(couponFixture(), {
      now: new Date("2026-05-31T23:59:59.000Z"),
    });
    expectCouponInvalid(result, /belum berlaku/);

    const afterExpiry = await runCouponValidation(couponFixture(), {
      now: new Date("2026-07-01T00:00:00.000Z"),
    });
    expectCouponInvalid(afterExpiry.result, /kedaluwarsa/);

    const atStart = await runCouponValidation(couponFixture(), {
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    assert.equal(atStart.result.valid, true);

    const atEnd = await runCouponValidation(couponFixture(), {
      now: new Date("2026-06-30T23:59:59.000Z"),
    });
    assert.equal(atEnd.result.valid, true);
  }

  {
    const { result } = await runCouponValidation(couponFixture(), {
      code: "  hemat20  ",
      basePrice: 150_000,
    });
    assert.equal(result.valid, true);
    if (result.valid) {
      assert.equal(result.discount, 30_000);
      assert.equal(result.finalPrice, 120_000);
      assert.deepEqual(result.coupon, {
        id: "coupon-1",
        promoCode: "HEMAT20",
        type: "PERCENT",
        value: 20,
      });
      assert.match(result.message, /HEMAT20/);
    }
  }

  {
    const normalized = await runCouponValidation(couponFixture(), {
      code: "  hemat20  ",
    });
    assert.equal(normalized.result.valid, true);
    const couponQuery = asRecord(normalized.state.couponWhere);
    const promo = asRecord(couponQuery.promoCode);
    assert.equal(promo.equals, "HEMAT20");
    assert.equal(promo.mode, "insensitive");
  }

  {
    const { result, state } = await runCouponValidation(
      couponFixture({ maxUsage: 5, usedCount: 3 }),
      { quotaUsage: 2 },
    );
    expectCouponInvalid(result, /Kuota kupon sudah habis/);
    assert.equal(state.orderCounts, 1);
    assert.deepEqual(state.orderWhere, {
      couponId: "coupon-1",
      OR: [
        { status: "PENDING_VERIFICATION" },
        { status: "PENDING_PAYMENT", expiresAt: { gt: NOW } },
      ],
    });

    const stillAvailable = await runCouponValidation(
      couponFixture({ maxUsage: 5, usedCount: 3 }),
      { quotaUsage: 1 },
    );
    assert.equal(stillAvailable.result.valid, true);
  }

  {
    const belowMinimum = await runCouponValidation(
      couponFixture({ minPurchase: 100_000 }),
      { basePrice: 99_999 },
    );
    expectCouponInvalid(belowMinimum.result, /Minimal belanja/);

    const exactMinimum = await runCouponValidation(
      couponFixture({ minPurchase: 100_000, type: "PERCENT", value: 10 }),
      { basePrice: 100_000 },
    );
    assert.equal(exactMinimum.result.valid, true);
    if (exactMinimum.result.valid) {
      assert.equal(exactMinimum.result.discount, 10_000);
      assert.equal(exactMinimum.result.finalPrice, 90_000);
    }
  }

  {
    const specificCourse = couponFixture({
      scope: "SPECIFIC_COURSES",
      targetIds: ["course-1"],
      value: 25,
    });
    const wrongType = await runCouponValidation(specificCourse, {
      productType: "package",
      productId: "package-1",
    });
    expectCouponInvalid(wrongType.result, /hanya berlaku untuk pembelian kelas/);

    const wrongCourse = await runCouponValidation(specificCourse, {
      productId: "course-2",
    });
    expectCouponInvalid(wrongCourse.result, /tidak berlaku untuk kelas/);

    const validCourse = await runCouponValidation(specificCourse, {
      productId: "course-1",
    });
    assert.equal(validCourse.result.valid, true);

    const malformedTargets = await runCouponValidation(
      couponFixture({
        scope: "SPECIFIC_COURSES",
        targetIds: "course-1",
      }),
      { productId: "course-1" },
    );
    expectCouponInvalid(malformedTargets.result, /tidak berlaku untuk kelas/);
  }

  {
    const specificPackage = couponFixture({
      scope: "SPECIFIC_PACKAGES",
      targetIds: ["package-1"],
    });
    const wrongType = await runCouponValidation(specificPackage, {
      productType: "course",
      productId: "package-1",
    });
    expectCouponInvalid(
      wrongType.result,
      /hanya berlaku untuk pembelian paket/,
    );

    const wrongPackage = await runCouponValidation(specificPackage, {
      productType: "package",
      productId: "package-2",
    });
    expectCouponInvalid(wrongPackage.result, /tidak berlaku untuk paket/);

    const validPackage = await runCouponValidation(specificPackage, {
      productType: "package",
      productId: "package-1",
    });
    assert.equal(validPackage.result.valid, true);
  }

  {
    const invalidValues = [0, -5, 101, 20.5, Number.NaN];
    for (const value of invalidValues) {
      const { result } = await runCouponValidation(
        couponFixture({ type: "PERCENT", value }),
      );
      expectCouponInvalid(result, /Nilai potongan kupon tidak valid/);
    }

    for (const value of [0, -1, 1.5, Number.NaN]) {
      const { result } = await runCouponValidation(
        couponFixture({ type: "NOMINAL", value }),
      );
      expectCouponInvalid(result, /Nilai potongan kupon tidak valid/);
    }
  }

  {
    const hundredPercent = await runCouponValidation(
      couponFixture({ type: "PERCENT", value: 100 }),
      { basePrice: 200_000 },
    );
    assert.equal(hundredPercent.result.valid, true);
    if (hundredPercent.result.valid) {
      assert.equal(hundredPercent.result.discount, 200_000);
      assert.equal(hundredPercent.result.finalPrice, 0);
    }

    const rounded = await runCouponValidation(
      couponFixture({ type: "PERCENT", value: 15 }),
      { basePrice: 33_333 },
    );
    assert.equal(rounded.result.valid, true);
    if (rounded.result.valid) {
      assert.equal(rounded.result.discount, 5_000);
      assert.equal(rounded.result.finalPrice, 28_333);
    }

    const nominalClamped = await runCouponValidation(
      couponFixture({ type: "NOMINAL", value: 500_000 }),
      { basePrice: 150_000 },
    );
    assert.equal(nominalClamped.result.valid, true);
    if (nominalClamped.result.valid) {
      assert.equal(nominalClamped.result.discount, 150_000);
      assert.equal(nominalClamped.result.finalPrice, 0);
    }

    const nominalExact = await runCouponValidation(
      couponFixture({ type: "NOMINAL", value: 150_000 }),
      { basePrice: 150_000 },
    );
    assert.equal(nominalExact.result.valid, true);
    if (nominalExact.result.valid) {
      assert.equal(nominalExact.result.finalPrice, 0);
    }

    const zeroPercent = await runCouponValidation(
      couponFixture({ type: "PERCENT", value: 20 }),
      { basePrice: 0 },
    );
    expectCouponInvalid(zeroPercent.result, /tidak menghasilkan potongan/);

    const zeroNominal = await runCouponValidation(
      couponFixture({ type: "NOMINAL", value: 25_000 }),
      { basePrice: 0 },
    );
    expectCouponInvalid(zeroNominal.result, /tidak menghasilkan potongan/);
  }
}

function testPackagePricing() {
  assert.equal(
    effectiveCoursePrice({ price: 200_000, discountPrice: null }),
    200_000,
  );
  assert.equal(
    effectiveCoursePrice({ price: 200_000, discountPrice: 150_000 }),
    150_000,
  );
  assert.equal(effectiveCoursePrice({ price: 200_000, discountPrice: 0 }), 0);
  assert.equal(
    effectiveCoursePrice({ price: 200_000, discountPrice: 200_000 }),
    200_000,
  );
  assert.equal(
    effectiveCoursePrice({ price: 200_000, discountPrice: 250_000 }),
    200_000,
  );
  assert.equal(
    effectiveCoursePrice({ price: 200_000, discountPrice: -1 }),
    200_000,
  );
  assert.equal(
    effectiveCoursePrice({ price: 200_000, discountPrice: Number.NaN }),
    200_000,
  );
  assert.equal(
    effectiveCoursePrice({ price: -50_000, discountPrice: 10_000 }),
    0,
  );

  assert.deepEqual(
    computePackagePricing({
      finalPrice: 200_000,
      courses: [
        { price: 200_000, discountPrice: 150_000 },
        { price: 100_000, discountPrice: null },
      ],
    }),
    { originalPrice: 250_000, finalPrice: 200_000, savings: 50_000 },
  );

  assert.deepEqual(
    computePackagePricing({
      pricingMode: "FIXED",
      priceValue: 300_000,
      finalPrice: 300_000,
      courses: [{ price: 100_000, discountPrice: 80_000 }],
    }),
    { originalPrice: 300_000, finalPrice: 300_000, savings: 0 },
  );

  assert.deepEqual(
    computePackagePricing({ finalPrice: -10_000, courses: [] }),
    { originalPrice: 0, finalPrice: 0, savings: 0 },
  );

  assert.deepEqual(
    computePackagePricing({
      finalPrice: 0,
      courses: [{ price: 200_000, discountPrice: 150_000 }],
    }),
    { originalPrice: 150_000, finalPrice: 0, savings: 150_000 },
  );
}

function testOrderCourses() {
  const sorted = resolveOrderCourses({
    orderCourses: [
      {
        courseId: "course-b",
        orderIndex: 2,
        titleSnapshot: "  Kelas B  ",
        priceSnapshot: 120_000,
        course: { title: "Fallback B" },
      },
      {
        courseId: "course-a",
        orderIndex: 1,
        titleSnapshot: "   ",
        priceSnapshot: 0,
        course: { title: " Kelas A " },
      },
      { courseId: "course-a", orderIndex: 3, titleSnapshot: "Duplikat" },
      { courseId: "", orderIndex: 0, titleSnapshot: "Tanpa ID" },
    ],
  });
  assert.deepEqual(sorted, [
    {
      courseId: "course-a",
      title: "Kelas A",
      orderIndex: 1,
      priceSnapshot: 0,
    },
    {
      courseId: "course-b",
      title: "Kelas B",
      orderIndex: 2,
      priceSnapshot: 120_000,
    },
  ]);
  assert.deepEqual(resolveOrderCourseIds({ orderCourses: [] }), []);

  const withMissingOrderIndex = resolveOrderCourses({
    orderCourses: [
      { courseId: "course-x", titleSnapshot: "Kelas X" },
      {
        courseId: "course-y",
        titleSnapshot: "",
        course: { title: "" },
        priceSnapshot: null,
      },
    ],
  });
  assert.deepEqual(withMissingOrderIndex, [
    {
      courseId: "course-x",
      title: "Kelas X",
      orderIndex: 1,
      priceSnapshot: null,
    },
    {
      courseId: "course-y",
      title: "Kelas",
      orderIndex: 2,
      priceSnapshot: null,
    },
  ]);

  const legacyCourse = resolveOrderCourses({
    orderCourses: [{ courseId: "", titleSnapshot: "Rusak" }],
    courseId: "course-legacy",
    course: { id: "course-lain", title: " Kelas Lama " },
  });
  assert.deepEqual(legacyCourse, [
    {
      courseId: "course-legacy",
      title: "Kelas Lama",
      orderIndex: 1,
      priceSnapshot: null,
    },
  ]);
  assert.deepEqual(
    resolveOrderCourseIds({
      course: { id: "course-only", title: "Kelas Only" },
    }),
    ["course-only"],
  );

  const packageFallback = resolveOrderCourses({
    package: {
      packageCourses: [
        {
          courseId: "course-p2",
          order: 2,
          course: { title: " Paket Dua " },
        },
        { courseId: "course-p1", order: 1, course: null },
        {
          courseId: "course-p1",
          order: 3,
          course: { title: "Duplikat" },
        },
      ],
    },
  });
  assert.deepEqual(packageFallback, [
    {
      courseId: "course-p1",
      title: "Kelas",
      orderIndex: 1,
      priceSnapshot: null,
    },
    {
      courseId: "course-p2",
      title: "Paket Dua",
      orderIndex: 2,
      priceSnapshot: null,
    },
  ]);

  assert.deepEqual(resolveOrderCourses({}), []);
}

function makeConflictClient(input: {
  activeEnrollments?: unknown[];
  activeOrders?: unknown[];
  enrollmentQueries?: unknown[];
  orderQueries?: unknown[];
}): ConflictClient {
  return {
    enrollment: {
      findMany: async (args: unknown) => {
        input.enrollmentQueries?.push(args);
        return input.activeEnrollments ?? [];
      },
    },
    order: {
      findMany: async (args: unknown) => {
        input.orderQueries?.push(args);
        return input.activeOrders ?? [];
      },
    },
  } as unknown as ConflictClient;
}

async function testOrderConflicts() {
  assert.deepEqual(BLOCKING_PENDING_ORDER_STATUSES, [
    "PENDING_PAYMENT",
    "PENDING_VERIFICATION",
  ]);

  {
    const enrollmentQueries: unknown[] = [];
    const orderQueries: unknown[] = [];
    const client = makeConflictClient({
      enrollmentQueries,
      orderQueries,
    });
    const none = await findOrderConflict(
      "user-1",
      { productType: "course", productId: "course-1", title: "Kelas", courseIds: [] },
      client,
      NOW,
    );
    assert.equal(none, null);
    assert.equal(enrollmentQueries.length, 0);
    assert.equal(orderQueries.length, 0);
  }

  {
    const enrollmentQueries: unknown[] = [];
    const orderQueries: unknown[] = [];
    const client = makeConflictClient({
      activeEnrollments: [
        {
          courseId: "course-1",
          course: { id: "course-1", slug: "kelas-satu", title: "Kelas Satu" },
          order: { invoiceNumber: "INV-2026-0001" },
        },
        {
          courseId: "course-2",
          course: { id: "course-2", slug: "kelas-dua", title: "Kelas Dua" },
          order: null,
        },
      ],
      enrollmentQueries,
      orderQueries,
    });
    const conflict = await findOrderConflict(
      "user-1",
      {
        productType: "course",
        productId: "course-1",
        title: "Kelas Satu",
        courseIds: ["course-1", "course-2", "course-1"],
      },
      client,
      NOW,
      { excludeOrderId: "order-dikecualikan" },
    );
    assert.ok(conflict);
    assert.equal(conflict.kind, "active_enrollment");
    assert.equal(conflict.conflictType, "ACTIVE_ENROLLMENT");
    assert.equal(conflict.invoiceNumber, "INV-2026-0001");
    assert.equal(conflict.status, "ACTIVE");
    assert.equal(conflict.statusLabel, "Sudah dimiliki");
    assert.equal(conflict.productType, "course");
    assert.equal(conflict.productTitle, "Kelas Satu");
    assert.deepEqual(conflict.conflictingCourseIds, ["course-1", "course-2"]);
    assert.deepEqual(conflict.conflictingCourseTitles, [
      "Kelas Satu",
      "Kelas Dua",
    ]);
    assert.equal(conflict.redirectUrl, "/belajar/kelas-satu");
    assert.equal(conflict.ctaLabel, "Buka kelas");
    assert.match(conflict.message, /Kelas Satu, dan Kelas Dua/);
    assert.equal(orderQueries.length, 0);

    const enrollmentWhere = asRecord(
      asRecord(enrollmentQueries[0]).where,
    );
    assert.equal(enrollmentWhere.userId, "user-1");
    assert.equal(enrollmentWhere.status, "ACTIVE");
    assert.deepEqual(enrollmentWhere.courseId, {
      in: ["course-1", "course-2"],
    });
    assert.deepEqual(enrollmentWhere.OR, [
      { orderId: null },
      { orderId: { not: "order-dikecualikan" } },
    ]);

    const packageConflict = await findOrderConflict(
      "user-1",
      {
        productType: "package",
        productId: "package-1",
        title: "Paket",
        courseIds: ["course-1"],
      },
      makeConflictClient({
        activeEnrollments: [
          {
            courseId: "course-1",
            course: { id: "course-1", slug: "kelas-satu", title: "Kelas Satu" },
            order: null,
          },
        ],
      }),
      NOW,
    );
    assert.ok(packageConflict);
    assert.equal(packageConflict.kind, "active_enrollment");
    assert.equal(packageConflict.redirectUrl, "/kelas-saya");
    assert.equal(packageConflict.ctaLabel, "Buka kelas saya");
    assert.equal(packageConflict.invoiceNumber, null);
    assert.match(packageConflict.message, /Paket ini tidak dapat dipesan/);
  }

  {
    const activePackageOrder = {
      id: "order-1",
      invoiceNumber: "INV-2026-0002",
      status: "PENDING_PAYMENT",
      courseId: null,
      packageId: "package-1",
      course: null,
      package: {
        id: "package-1",
        slug: "paket-fullstack",
        title: "Fullstack",
        packageCourses: [
          {
            courseId: "course-1",
            order: 1,
            course: {
              id: "course-1",
              slug: "kelas-satu",
              title: "Kelas Satu",
            },
          },
        ],
      },
      orderCourses: [],
    };

    const orderQueries: unknown[] = [];
    const containsCourse = await findOrderConflict(
      "user-1",
      {
        productType: "course",
        productId: "course-1",
        title: "Kelas Satu",
        courseIds: ["course-1"],
      },
      makeConflictClient({
        activeOrders: [activePackageOrder],
        orderQueries,
      }),
      NOW,
      { excludeOrderId: "order-dikecualikan" },
    );
    assert.ok(containsCourse);
    assert.equal(containsCourse.kind, "pending_order");
    assert.equal(containsCourse.conflictType, "PACKAGE_CONTAINS_COURSE");
    assert.equal(containsCourse.invoiceNumber, "INV-2026-0002");
    assert.equal(containsCourse.status, "PENDING_PAYMENT");
    assert.equal(containsCourse.statusLabel, "Menunggu pembayaran");
    assert.equal(containsCourse.productType, "package");
    assert.equal(containsCourse.productTitle, "Fullstack");
    assert.deepEqual(containsCourse.conflictingCourseIds, ["course-1"]);
    assert.deepEqual(containsCourse.conflictingCourseTitles, ["Kelas Satu"]);
    assert.equal(
      containsCourse.redirectUrl,
      "/pesanan/INV-2026-0002/bayar",
    );
    assert.equal(containsCourse.ctaLabel, "Lihat pesanan paket");
    assert.match(containsCourse.message, /pesanan paket Fullstack/);
    assert.match(containsCourse.message, /menunggu pembayaran/);

    const orderWhere = asRecord(asRecord(orderQueries[0]).where);
    assert.equal(orderWhere.userId, "user-1");
    assert.equal(asRecord(orderWhere.id).not, "order-dikecualikan");
    assert.deepEqual(orderWhere.OR, [
      { status: "PENDING_PAYMENT", expiresAt: { gt: NOW } },
      { status: "PENDING_VERIFICATION" },
    ]);

    const overlapPackage = await findOrderConflict(
      "user-1",
      {
        productType: "package",
        productId: "package-2",
        title: "Paket Lain",
        courseIds: ["course-1"],
      },
      makeConflictClient({ activeOrders: [activePackageOrder] }),
      NOW,
    );
    assert.ok(overlapPackage);
    assert.equal(overlapPackage.conflictType, "PACKAGE_OVERLAP");
    assert.match(overlapPackage.message, /Paket ini tidak dapat dipesan/);

    const courseInPackage = await findOrderConflict(
      "user-1",
      {
        productType: "package",
        productId: "package-2",
        title: "Paket Lain",
        courseIds: ["course-1"],
      },
      makeConflictClient({
        activeOrders: [
          {
            id: "order-2",
            invoiceNumber: "INV-2026-0003",
            status: "PENDING_PAYMENT",
            courseId: "course-1",
            packageId: null,
            course: { id: "course-1", slug: "kelas-satu", title: "Kelas Satu" },
            package: null,
            orderCourses: [],
          },
        ],
      }),
      NOW,
    );
    assert.ok(courseInPackage);
    assert.equal(courseInPackage.conflictType, "COURSE_IN_PACKAGE");
    assert.equal(courseInPackage.productType, "course");
    assert.equal(courseInPackage.ctaLabel, "Lihat pesanan kelas");
    assert.match(courseInPackage.message, /pesanan kelas Kelas Satu/);

    const pendingCourse = await findOrderConflict(
      "user-1",
      {
        productType: "course",
        productId: "course-1",
        title: "Kelas Satu",
        courseIds: ["course-1"],
      },
      makeConflictClient({
        activeOrders: [
          {
            id: "order-3",
            invoiceNumber: "INV-2026-0004",
            status: "PENDING_VERIFICATION",
            courseId: "course-1",
            packageId: null,
            course: { id: "course-1", slug: "kelas-satu", title: "Kelas Satu" },
            package: null,
            orderCourses: [
              {
                courseId: "course-1",
                orderIndex: 1,
                titleSnapshot: "Kelas Snapshot",
                priceSnapshot: 150_000,
                course: { id: "course-1", slug: "kelas-satu", title: "Lama" },
              },
            ],
          },
        ],
      }),
      NOW,
    );
    assert.ok(pendingCourse);
    assert.equal(pendingCourse.conflictType, "COURSE_PENDING");
    assert.equal(pendingCourse.status, "PENDING_VERIFICATION");
    assert.equal(pendingCourse.statusLabel, "Menunggu verifikasi");
    assert.equal(pendingCourse.redirectUrl, "/pesanan/INV-2026-0004");
    assert.equal(pendingCourse.ctaLabel, "Lihat pesanan kelas");
    assert.deepEqual(pendingCourse.conflictingCourseTitles, [
      "Kelas Snapshot",
    ]);
    assert.match(pendingCourse.message, /menunggu verifikasi admin/);

    const noOverlap = await findOrderConflict(
      "user-1",
      {
        productType: "course",
        productId: "course-9",
        title: "Kelas Sembilan",
        courseIds: ["course-9"],
      },
      makeConflictClient({ activeOrders: [activePackageOrder] }),
      NOW,
    );
    assert.equal(noOverlap, null);
  }
}

function makeAccessClient(input: {
  enrollmentsFirst?: unknown;
  enrollmentsMany?: unknown[];
  ordersFirst?: unknown[];
}) {
  const calls: Array<{ method: string; args: unknown }> = [];
  const orderQueue = [...(input.ordersFirst ?? [])];
  const client = {
    enrollment: {
      findFirst: async (args: unknown) => {
        calls.push({ method: "enrollment.findFirst", args });
        return input.enrollmentsFirst ?? null;
      },
      findMany: async (args: unknown) => {
        calls.push({ method: "enrollment.findMany", args });
        return input.enrollmentsMany ?? [];
      },
    },
    order: {
      findFirst: async (args: unknown) => {
        calls.push({ method: "order.findFirst", args });
        return orderQueue.shift() ?? null;
      },
    },
  } as unknown as AccessClient;
  return { client, calls };
}

async function testProductAccess() {
  const courseTarget = {
    productType: "course" as const,
    productId: "course-1",
    slug: "kelas-satu",
    title: "Kelas Satu",
    courseIds: ["course-1"],
  };

  {
    const { client, calls } = makeAccessClient({
      enrollmentsFirst: { id: "enrollment-1" },
    });
    const result = await checkProductAccess("user-1", courseTarget, client, NOW);
    assert.equal(result.owned, true);
    assert.equal(result.pendingOrder, null);
    assert.equal(result.message, "Kamu sudah memiliki kelas ini.");
    assert.equal(result.continueHref, "/belajar/kelas-satu");

    const ownedWhere = asRecord(asRecord(calls[1]?.args).where);
    assert.deepEqual(ownedWhere.status, {
      in: [
        "APPROVED",
        "REFUND_REQUESTED",
        "REFUND_PROCESSING",
        "REFUND_REJECTED",
      ],
    });
  }

  {
    const { client } = makeAccessClient({
      ordersFirst: [{ id: "order-owned" }],
    });
    const result = await checkProductAccess("user-1", courseTarget, client, NOW);
    assert.equal(result.owned, true);
    assert.equal(result.pendingOrder, null);
  }

  {
    const { client } = makeAccessClient({
      ordersFirst: [
        null,
        {
          id: "order-pending",
          invoiceNumber: "INV-2026-0010",
          status: "PENDING_PAYMENT",
        },
      ],
    });
    const result = await checkProductAccess("user-1", courseTarget, client, NOW);
    assert.equal(result.owned, false);
    assert.deepEqual(result.pendingOrder, {
      id: "order-pending",
      invoiceNumber: "INV-2026-0010",
      status: "PENDING_PAYMENT",
      statusLabel: "Menunggu pembayaran",
      ctaLabel: "Lanjutkan pembayaran",
      href: "/pesanan/INV-2026-0010/bayar",
    });
    assert.match(result.message ?? "", /menunggu diselesaikan/);
    assert.equal(result.continueHref, "/pesanan/INV-2026-0010/bayar");
  }

  {
    const { client } = makeAccessClient({
      ordersFirst: [
        null,
        {
          id: "order-verifikasi",
          invoiceNumber: "INV-2026-0011",
          status: "PENDING_VERIFICATION",
        },
      ],
    });
    const result = await checkProductAccess("user-1", courseTarget, client, NOW);
    assert.deepEqual(result.pendingOrder, {
      id: "order-verifikasi",
      invoiceNumber: "INV-2026-0011",
      status: "PENDING_VERIFICATION",
      statusLabel: "Menunggu verifikasi",
      ctaLabel: "Lihat pesanan",
      href: "/pesanan/INV-2026-0011",
    });
  }

  {
    const { client } = makeAccessClient({});
    const result = await checkProductAccess("user-1", courseTarget, client, NOW, {
      excludeOrderId: "order-excluded",
    });
    assert.deepEqual(result, { owned: false, pendingOrder: null });
  }

  const packageTarget = {
    productType: "package" as const,
    productId: "package-1",
    slug: "paket-fullstack",
    title: "Paket Fullstack",
    courseIds: ["course-1", "course-2", "course-1"],
  };

  {
    const { client, calls } = makeAccessClient({
      enrollmentsMany: [{ courseId: "course-1" }, { courseId: "course-2" }],
    });
    const result = await checkProductAccess("user-1", packageTarget, client, NOW);
    assert.equal(result.owned, true);
    assert.equal(result.pendingOrder, null);
    assert.equal(result.message, "Kamu sudah memiliki paket ini.");
    assert.equal(result.continueHref, "/kelas-saya");
    assert.deepEqual(asRecord(asRecord(calls[1]?.args).where).courseId, {
      in: ["course-1", "course-2"],
    });
  }

  {
    const { client } = makeAccessClient({
      ordersFirst: [null, { id: "order-paket" }],
      enrollmentsMany: [{ courseId: "course-1" }],
    });
    const result = await checkProductAccess("user-1", packageTarget, client, NOW, {
      excludeOrderId: "order-excluded",
    });
    assert.equal(result.owned, false);
    assert.equal(result.pendingOrder, null);
  }

  {
    const { client, calls } = makeAccessClient({
      ordersFirst: [{ id: "order-paket-owned" }],
    });
    const result = await checkProductAccess("user-1", packageTarget, client, NOW);
    assert.equal(result.owned, true);
    const ownedWhere = asRecord(asRecord(calls[0]?.args).where);
    assert.equal(ownedWhere.packageId, "package-1");
    assert.deepEqual(ownedWhere.status, { in: [
      "APPROVED",
      "REFUND_REQUESTED",
      "REFUND_PROCESSING",
      "REFUND_REJECTED",
    ] });
  }
}

function testOrderUtils() {
  assert.deepEqual(getOrderStatusMeta("REJECTED"), {
    label: "Ditolak",
    badgeVariant: "danger",
  });
  assert.deepEqual(getOrderStatusMeta("APPROVED"), {
    label: "Terverifikasi",
    badgeVariant: "success",
  });
  assert.deepEqual(getOrderStatusMeta("STATUS_BARU"), {
    label: "STATUS_BARU",
    badgeVariant: "neutral",
  });
  assert.deepEqual(getRefundStatusMeta("COMPLETED"), {
    label: "Selesai",
    badgeVariant: "success",
  });
  assert.deepEqual(getRefundStatusMeta("REJECTED"), {
    label: "Ditolak",
    badgeVariant: "danger",
  });

  const future = new Date("2026-06-16T10:00:00.000Z");
  const past = new Date("2026-06-14T10:00:00.000Z");
  assert.equal(getEffectiveOrderStatus("APPROVED", past, NOW), "APPROVED");
  assert.equal(
    getEffectiveOrderStatus("PENDING_PAYMENT", future, NOW),
    "PENDING_PAYMENT",
  );
  assert.equal(
    getEffectiveOrderStatus("PENDING_PAYMENT", past, NOW),
    "EXPIRED",
  );
  assert.equal(
    getEffectiveOrderStatus("PENDING_PAYMENT", NOW, NOW),
    "PENDING_PAYMENT",
  );
  assert.equal(
    getEffectiveOrderStatus("PENDING_PAYMENT", "bukan-tanggal", NOW),
    "PENDING_PAYMENT",
  );

  assert.equal(calculateRecommendedRefundPercent(0), 100);
  assert.equal(calculateRecommendedRefundPercent(10), 50);
  assert.equal(calculateRecommendedRefundPercent(20), 50);
  assert.equal(calculateRecommendedRefundPercent(21), 0);

  const verifiedAt = new Date("2026-06-15T08:00:00.000Z");
  const eligible = getRefundEligibility({
    status: "APPROVED",
    verifiedAt,
    hasRefund: false,
    now: NOW,
  });
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.reason, null);
  assert.equal(eligible.hoursRemaining, 22);
  assert.equal(
    eligible.deadline?.toISOString(),
    "2026-06-16T08:00:00.000Z",
  );

  const alreadyRequested = getRefundEligibility({
    status: "REJECTED",
    verifiedAt,
    hasRefund: true,
    now: NOW,
  });
  assert.equal(alreadyRequested.eligible, false);
  assert.match(alreadyRequested.reason ?? "", /sudah pernah dikirim/);
  assert.equal(alreadyRequested.deadline?.toISOString(), "2026-06-16T08:00:00.000Z");
  assert.equal(alreadyRequested.hoursRemaining, null);

  const notApproved = getRefundEligibility({
    status: "REJECTED",
    verifiedAt: null,
    hasRefund: false,
    now: NOW,
  });
  assert.equal(notApproved.eligible, false);
  assert.match(notApproved.reason ?? "", /sudah terverifikasi/);
  assert.equal(notApproved.deadline, null);

  const missingVerifiedAt = getRefundEligibility({
    status: "APPROVED",
    verifiedAt: null,
    hasRefund: false,
    now: NOW,
  });
  assert.equal(missingVerifiedAt.eligible, false);
  assert.match(missingVerifiedAt.reason ?? "", /belum tercatat/);

  const expired = getRefundEligibility({
    status: "APPROVED",
    verifiedAt,
    hasRefund: false,
    now: new Date("2026-06-16T08:00:00.001Z"),
  });
  assert.equal(expired.eligible, false);
  assert.match(expired.reason ?? "", /24 jam/);
  assert.equal(expired.hoursRemaining, null);

  const deadlineBoundary = getRefundEligibility({
    status: "APPROVED",
    verifiedAt,
    hasRefund: false,
    now: new Date("2026-06-16T08:00:00.000Z"),
  });
  assert.equal(deadlineBoundary.eligible, true);
  assert.equal(deadlineBoundary.hoursRemaining, 1);

  assert.equal(formatProductLabel("course", " React Dasar "), "Kelas React Dasar");
  assert.equal(formatProductLabel("package", "Fullstack"), "Paket Fullstack");
  assert.equal(
    formatProductLabel("package", "Paket Backend"),
    "Paket Backend",
  );
}

async function main() {
  await testCouponRules();
  testPackagePricing();
  testOrderCourses();
  await testOrderConflicts();
  await testProductAccess();
  testOrderUtils();
  console.log("order-rules: semua pengujian lulus");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
