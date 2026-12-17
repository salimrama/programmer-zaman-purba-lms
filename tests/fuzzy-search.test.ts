import assert from "node:assert/strict";
import {
  normalizeText,
  searchCourses,
  searchPackages,
  suggestCategories,
  TECH_ALIASES,
  type SearchCourseInput,
  type SearchPackageInput,
} from "../src/lib/fuzzy-search";

const courses: SearchCourseInput[] = [
  {
    id: "course-database",
    code: "KLS-2612-0005",
    slug: "database-sql",
    title: "Database SQL",
    category: "Database",
    description: "Belajar query SQL, relasi tabel, dan mengelola basis data.",
    chapters: [
      {
        title: "Query dan Relasi Dasar",
        materials: [
          { title: "Membaca data dengan SELECT" },
          { title: "Relasi tabel dan foreign key" },
        ],
      },
    ],
  },
  {
    id: "course-golang",
    code: "KLS-2612-0001",
    slug: "golang-untuk-pemula",
    title: "Golang untuk Pemula",
    category: "Pemrograman",
    description: "Belajar bahasa Go dari dasar sampai membangun program.",
    chapters: [
      {
        title: "Dasar Bahasa Go",
        materials: [{ title: "Instalasi Go dan program pertama" }],
      },
    ],
  },
  {
    id: "course-python",
    code: "KLS-2612-0006",
    slug: "python-dasar",
    title: "Python Dasar",
    category: "Pemrograman",
    description: "Belajar Python untuk pemula.",
    chapters: [],
  },
  {
    id: "course-javascript",
    code: "KLS-2612-0003",
    slug: "dasar-javascript",
    title: "Dasar JavaScript",
    category: "Fundamental",
    description: "Dasar pemrograman JavaScript untuk web.",
    chapters: [],
  },
  {
    id: "course-react",
    code: "KLS-2612-0002",
    slug: "react-fundamentals",
    title: "React Fundamentals",
    category: "Framework",
    description: "Membangun antarmuka dengan React.",
    chapters: [],
  },
  {
    id: "course-related",
    code: "KLS-2612-0009",
    slug: "backend-dasar",
    title: "Backend Dasar",
    category: "Pemrograman",
    description: "Membangun API backend.",
    chapters: [
      {
        title: "Database dan API",
        materials: [{ title: "Database Indexing" }],
      },
    ],
  },
];

const packages: SearchPackageInput[] = [
  {
    id: "package-backend",
    slug: "paket-backend",
    title: "Paket Backend",
    tagline: "Jalur belajar backend.",
    description: "Paket backend lengkap.",
    packageCourses: [
      { course: { id: "course-database", title: "Database SQL" } },
      { course: { id: "course-golang", title: "Golang untuk Pemula" } },
    ],
  },
  {
    id: "package-web",
    slug: "paket-web",
    title: "Paket Web Dasar",
    tagline: "Belajar web dari nol.",
    description: "Paket web dasar.",
    packageCourses: [
      { course: { id: "course-javascript", title: "Dasar JavaScript" } },
      { course: { id: "course-react", title: "React Fundamentals" } },
    ],
  },
];

function topCourse(query: string) {
  return searchCourses(query, courses)[0];
}

assert.equal(normalizeText("  Basis-Data_Ü/&,."), "basis data u");
assert.equal(TECH_ALIASES.k8s, "devops");
assert.equal(TECH_ALIASES.sql, "database");

assert.equal(topCourse("databs")?.title, "Database SQL");
assert.deepEqual(suggestCategories("databs"), ["Database"]);
assert.equal(topCourse("databs")?.matchType, "fuzzy");
assert.equal(topCourse("databs")?.matchReason, "Judul cocok");

assert.equal(topCourse("databse")?.title, "Database SQL");
assert.equal(topCourse("dtbs")?.title, "Database SQL");
assert.equal(topCourse("dtbs")?.matchType, "alias");
assert.equal(topCourse("db")?.title, "Database SQL");
assert.equal(topCourse("dat")?.title, "Database SQL");
assert.equal(topCourse("golng")?.title, "Golang untuk Pemula");
assert.equal(topCourse("pyton")?.title, "Python Dasar");
assert.equal(topCourse("js")?.title, "Dasar JavaScript");
assert.equal(topCourse("reac")?.title, "React Fundamentals");

const multiToken = searchCourses("databs sql", courses);
assert.equal(multiToken[0]?.title, "Database SQL");
assert.ok(
  multiToken.some(
    (course) =>
      course.title === "Backend Dasar" &&
      course.matchReason.includes("Database"),
  ),
);

const packageResults = searchPackages("databs", packages);
assert.equal(packageResults[0]?.title, "Paket Backend");
assert.ok(packageResults[0]?.matchReason.includes("Database SQL"));

assert.equal(searchCourses("zzzzqqq", courses).length, 0);
assert.equal(searchPackages("zzzzqqq", packages).length, 0);

console.log("fuzzy-search: semua pengujian lulus");
