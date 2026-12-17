export const ONBOARDING_FOCUS_VALUES = [
  "Dasar Pemrograman",
  "Backend Development",
  "Frontend Development",
  "Fullstack Web Development",
  "DevOps & Cloud",
] as const;

export const ONBOARDING_EXPERIENCE_VALUES = [
  "Belum pernah ngoding sama sekali",
  "Paham dasar-dasarnya saja",
  "Pernah membuat beberapa proyek kecil",
  "Sudah bekerja / berpengalaman",
] as const;

export const ONBOARDING_INTEREST_VALUES = [
  "JavaScript / TypeScript",
  "Go (Golang)",
  "Java",
  "PHP",
  "Python",
  "Database & SQL",
  "Docker & Linux",
  "Belum tahu, pilihkan saja untuk saya",
] as const;

export const ONBOARDING_WEEKLY_VALUES = [
  "Santai (1-3 jam / minggu)",
  "Rutin (4-7 jam / minggu)",
  "Intensif (8+ jam / minggu)",
] as const;

export type OnboardingFocus = (typeof ONBOARDING_FOCUS_VALUES)[number];
export type OnboardingExperience =
  (typeof ONBOARDING_EXPERIENCE_VALUES)[number];
export type OnboardingInterest = (typeof ONBOARDING_INTEREST_VALUES)[number];
export type OnboardingWeeklyGoal = (typeof ONBOARDING_WEEKLY_VALUES)[number];

export interface OnboardingOption<T extends string> {
  value: T;
  title: string;
  description: string;
}

export const ONBOARDING_FOCUS_OPTIONS: ReadonlyArray<
  OnboardingOption<OnboardingFocus>
> = [
  {
    value: "Dasar Pemrograman",
    title: "Dasar Pemrograman",
    description:
      "Baru mulai dari nol dan ingin memahami logika coding serta struktur data.",
  },
  {
    value: "Backend Development",
    title: "Backend Development",
    description:
      "Membangun API, mengelola database, dan logika di sisi server.",
  },
  {
    value: "Frontend Development",
    title: "Frontend Development",
    description:
      "Membuat tampilan antarmuka website yang interaktif dan responsif.",
  },
  {
    value: "Fullstack Web Development",
    title: "Fullstack Web Development",
    description:
      "Menguasai pengembangan aplikasi web dari sisi tampilan hingga server.",
  },
  {
    value: "DevOps & Cloud",
    title: "DevOps & Cloud",
    description:
      "Belajar deployment, container (Docker), dan pengelolaan server.",
  },
];

export const ONBOARDING_EXPERIENCE_OPTIONS: ReadonlyArray<
  OnboardingOption<OnboardingExperience>
> = [
  {
    value: "Belum pernah ngoding sama sekali",
    title: "Belum pernah ngoding sama sekali",
    description:
      "Benar-benar baru mulai dan membutuhkan materi dari konsep paling dasar.",
  },
  {
    value: "Paham dasar-dasarnya saja",
    title: "Paham dasar-dasarnya saja",
    description:
      "Sudah mengenal variabel, perulangan, atau HTML/CSS dasar, tetapi belum pernah membuat proyek utuh.",
  },
  {
    value: "Pernah membuat beberapa proyek kecil",
    title: "Pernah membuat beberapa proyek kecil",
    description:
      "Sudah terbiasa menulis kode dan ingin memperdalam best practice atau teknologi baru.",
  },
  {
    value: "Sudah bekerja / berpengalaman",
    title: "Sudah bekerja / berpengalaman",
    description:
      "Ingin meningkatkan kemampuan ke arsitektur skala besar atau tech stack spesifik.",
  },
];

export const ONBOARDING_INTEREST_OPTIONS: ReadonlyArray<
  OnboardingOption<OnboardingInterest>
> = [
  {
    value: "JavaScript / TypeScript",
    title: "JavaScript / TypeScript",
    description: "Web, Node.js, React, Next.js",
  },
  {
    value: "Go (Golang)",
    title: "Go (Golang)",
    description: "Backend performa tinggi & microservices",
  },
  {
    value: "Java",
    title: "Java",
    description: "Enterprise backend & Spring Boot",
  },
  {
    value: "PHP",
    title: "PHP",
    description: "Web development & Laravel",
  },
  {
    value: "Python",
    title: "Python",
    description: "Backend, scripting, & data",
  },
  {
    value: "Database & SQL",
    title: "Database & SQL",
    description: "MySQL, PostgreSQL, MongoDB",
  },
  {
    value: "Docker & Linux",
    title: "Docker & Linux",
    description: "Containerization & deployment",
  },
  {
    value: "Belum tahu, pilihkan saja untuk saya",
    title: "Belum tahu, pilihkan saja untuk saya",
    description: "Opsi khusus bagi pemula yang belum menentukan pilihan",
  },
];

export const ONBOARDING_WEEKLY_OPTIONS: ReadonlyArray<
  OnboardingOption<OnboardingWeeklyGoal>
> = [
  {
    value: "Santai (1-3 jam / minggu)",
    title: "Santai (1-3 jam / minggu)",
    description: "Belajar di sela kesibukan kuliah atau kerja.",
  },
  {
    value: "Rutin (4-7 jam / minggu)",
    title: "Rutin (4-7 jam / minggu)",
    description: "Belajar konsisten sekitar 1 jam setiap hari.",
  },
  {
    value: "Intensif (8+ jam / minggu)",
    title: "Intensif (8+ jam / minggu)",
    description: "Fokus mengejar target skill dalam waktu cepat.",
  },
];

export const ONBOARDING_STEP_COUNT = 4;
