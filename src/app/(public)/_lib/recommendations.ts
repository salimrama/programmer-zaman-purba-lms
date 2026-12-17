interface StoredOnboarding {
  focus: string;
  experience: string | null;
  interests: string[];
}

export interface RankableCourse {
  category: string;
  level: string;
  createdAt: Date;
  _count: {
    enrollments: number;
    orders: number;
  };
}

const FOCUS_CATEGORY_MAP: Record<string, string[]> = {
  "Dasar Pemrograman": ["Fundamental", "Pemrograman"],
  "Backend Development": ["Database", "Pemrograman", "Arsitektur", "DevOps"],
  "Frontend Development": ["Framework", "Fundamental", "Mobile"],
  "Fullstack Web Development": [
    "Framework",
    "Fundamental",
    "Database",
    "Pemrograman",
  ],
  "DevOps & Cloud": ["DevOps", "Tools", "Arsitektur"],
};

const INTEREST_CATEGORY_MAP: Record<string, string[]> = {
  "JavaScript / TypeScript": ["Framework", "Fundamental"],
  "Go (Golang)": ["Pemrograman"],
  Java: ["Pemrograman", "Arsitektur"],
  PHP: ["Pemrograman"],
  Python: ["Pemrograman"],
  "Database & SQL": ["Database"],
  "Docker & Linux": ["DevOps", "Tools"],
};

const EXPERIENCE_LEVEL_MAP: Record<string, string[]> = {
  "Belum pernah ngoding sama sekali": ["PEMULA"],
  "Paham dasar-dasarnya saja": ["PEMULA", "MENENGAH"],
  "Pernah membuat beberapa proyek kecil": ["MENENGAH", "MAHIR"],
  "Sudah bekerja / berpengalaman": ["MAHIR", "MENENGAH"],
};

export function parseStoredOnboarding(
  value: unknown,
): StoredOnboarding | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (record.skipped === true) {
    return null;
  }
  const focus = typeof record.focus === "string" ? record.focus : null;
  if (!focus) {
    return null;
  }
  const experience =
    typeof record.experience === "string" ? record.experience : null;
  const interests = Array.isArray(record.interests)
    ? record.interests.filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  return { focus, experience, interests };
}

function popularityValue(course: RankableCourse) {
  return course._count.enrollments * 3 + course._count.orders;
}

function comparePopularity<T extends RankableCourse>(a: T, b: T) {
  const popularityDiff = popularityValue(b) - popularityValue(a);
  if (popularityDiff !== 0) {
    return popularityDiff;
  }
  return b.createdAt.getTime() - a.createdAt.getTime();
}

export function rankCourses<T extends RankableCourse>(
  courses: T[],
  onboardingData: unknown,
): { courses: T[]; personalized: boolean } {
  const sortedPopular = [...courses].sort(comparePopularity);
  const stored = parseStoredOnboarding(onboardingData);

  if (!stored) {
    return { courses: sortedPopular, personalized: false };
  }

  const focusCategories = FOCUS_CATEGORY_MAP[stored.focus] ?? [];
  const interestCategories = stored.interests.flatMap(
    (interest) => INTEREST_CATEGORY_MAP[interest] ?? [],
  );
  const experienceLevels = stored.experience
    ? (EXPERIENCE_LEVEL_MAP[stored.experience] ?? [])
    : [];

  const scored = courses.map((course) => {
    let score = 0;
    if (focusCategories.includes(course.category)) {
      score += 4;
    }
    if (interestCategories.includes(course.category)) {
      score += 2;
    }
    if (experienceLevels.includes(course.level)) {
      score += 1;
    }
    return { course, score };
  });

  const maxScore = scored.reduce(
    (highest, item) => Math.max(highest, item.score),
    0,
  );
  if (maxScore === 0) {
    return { courses: sortedPopular, personalized: false };
  }

  const ranked = scored
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return comparePopularity(a.course, b.course);
    })
    .map((item) => item.course);

  return { courses: ranked, personalized: true };
}
