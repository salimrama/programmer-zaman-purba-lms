import assert from "node:assert/strict";
import {
  compareNumericOrder,
  getChapterDisplayTitle,
  sortByNumericOrder,
  sortChaptersByOrder,
  sortMaterialsByOrder,
  sortQuizItemsByOrder,
  stripChapterPrefix,
} from "../src/components/player/outline-utils";

function testStripChapterPrefix() {
  assert.equal(stripChapterPrefix("Bab 1 — Pendahuluan"), "Pendahuluan");
  assert.equal(stripChapterPrefix("Bab 10 - Penanganan Error"), "Penanganan Error");
  assert.equal(stripChapterPrefix("Bab 14: Aplikasi Ujian"), "Aplikasi Ujian");
  assert.equal(stripChapterPrefix("Bab 2. Dasar Pemrograman"), "Dasar Pemrograman");
  assert.equal(stripChapterPrefix("Bab 4 – Enum dan Struct"), "Enum dan Struct");
  assert.equal(stripChapterPrefix("BAB 3: Kasus Khusus"), "Kasus Khusus");
  assert.equal(stripChapterPrefix("bab 7 - Variabel"), "Variabel");
  assert.equal(stripChapterPrefix("  Bab 5 — Spasi  "), "Spasi");
  assert.equal(stripChapterPrefix("Dasar Pemrograman"), "Dasar Pemrograman");
  assert.equal(stripChapterPrefix("Bab 1"), "Bab 1");
  assert.equal(stripChapterPrefix("Bab 1 —"), "Bab 1 —");
  assert.equal(stripChapterPrefix(""), "");
  assert.equal(stripChapterPrefix("   "), "");

  assert.equal(
    getChapterDisplayTitle("Bab 10 - Penanganan Error"),
    "Penanganan Error",
  );
  assert.equal(getChapterDisplayTitle("Dasar Pemrograman"), "Dasar Pemrograman");
}

function testNumericSorting() {
  assert.equal(compareNumericOrder(2, 10), -8);
  assert.equal(compareNumericOrder(10, 2), 8);
  assert.equal(compareNumericOrder(3, 3), 0);

  const chapterOrders = [10, 2, 14, 1];
  const sortedNumbers = sortByNumericOrder(chapterOrders, (order) => order);
  assert.deepEqual(sortedNumbers, [1, 2, 10, 14]);
  assert.deepEqual(chapterOrders, [10, 2, 14, 1], "array asli tidak boleh berubah");
  assert.notEqual(sortedNumbers, chapterOrders);

  const chapters = [
    { id: "bab-10", order: 10 },
    { id: "bab-2", order: 2 },
    { id: "bab-14", order: 14 },
    { id: "bab-1", order: 1 },
  ];
  const sortedChapters = sortChaptersByOrder(chapters);
  assert.deepEqual(
    sortedChapters.map((chapter) => chapter.id),
    ["bab-1", "bab-2", "bab-10", "bab-14"],
  );
  assert.deepEqual(
    chapters.map((chapter) => chapter.id),
    ["bab-10", "bab-2", "bab-14", "bab-1"],
    "array bab asli tidak boleh berubah",
  );

  const materials = [
    { id: "materi-10", order: 10 },
    { id: "materi-2", order: 2 },
    { id: "materi-14", order: 14 },
    { id: "materi-1", order: 1 },
  ];
  const sortedMaterials = sortMaterialsByOrder(materials);
  assert.deepEqual(
    sortedMaterials.map((material) => material.id),
    ["materi-1", "materi-2", "materi-10", "materi-14"],
  );
  assert.deepEqual(
    materials.map((material) => material.id),
    ["materi-10", "materi-2", "materi-14", "materi-1"],
    "array materi asli tidak boleh berubah",
  );
}

function testQuizItemsSorting() {
  const quizzes = [
    { id: "c14-m2", chapterOrder: 14, materialOrder: 2 },
    { id: "c2-m10", chapterOrder: 2, materialOrder: 10 },
    { id: "c10-m1", chapterOrder: 10, materialOrder: 1 },
    { id: "c1-m2", chapterOrder: 1, materialOrder: 2 },
    { id: "c2-m2", chapterOrder: 2, materialOrder: 2 },
    { id: "c1-m10", chapterOrder: 1, materialOrder: 10 },
    { id: "c14-m1", chapterOrder: 14, materialOrder: 1 },
    { id: "c10-m2", chapterOrder: 10, materialOrder: 2 },
  ];
  const originalIds = quizzes.map((quiz) => quiz.id);
  const sorted = sortQuizItemsByOrder(quizzes);
  assert.deepEqual(
    sorted.map((quiz) => quiz.id),
    [
      "c1-m2",
      "c1-m10",
      "c2-m2",
      "c2-m10",
      "c10-m1",
      "c10-m2",
      "c14-m1",
      "c14-m2",
    ],
  );
  assert.deepEqual(
    quizzes.map((quiz) => quiz.id),
    originalIds,
    "array item kuis asli tidak boleh berubah",
  );
  assert.notEqual(sorted, quizzes);
}

function main() {
  testStripChapterPrefix();
  testNumericSorting();
  testQuizItemsSorting();
  console.log("player-sidebar-helpers: semua pengujian lulus");
}

main();
