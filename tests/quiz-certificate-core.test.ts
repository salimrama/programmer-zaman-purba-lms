import assert from "node:assert/strict";
import {
  buildQuizSessionPayload,
  hydrateSessionQuestions,
  isSessionPastGrace,
  parseQuizOptions,
  shuffleQuizQuestionOrder,
  type QuizQuestionRow,
} from "../src/app/api/learning/_lib/quiz-session";
import {
  QUIZ_SECONDS_PER_QUESTION,
  QUIZ_SUBMIT_GRACE_SECONDS,
  getQuizDurationMinutes,
  getQuizDurationSeconds,
} from "../src/lib/quiz-config";
import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  QUIZ_PASSING_GRADE_PERCENT,
  isQuizScorePassing,
} from "../src/lib/learning-rules";
import {
  buildCertificateImageStoragePath,
  buildCertificateMetadataSnapshot,
  buildCertificateTemplateSnapshot,
  parseCertificateTemplateSnapshot,
  readCertificateArchiveHistory,
  resolveCertificateMetadataSnapshot,
  resolveNextCertificateVersion,
} from "../src/lib/pdf/certificate";
import {
  CertificateRenderQueueError,
  withCertificateRenderSlot,
} from "../src/app/api/learning/_lib/certificate-render-queue";

function flushImmediate() {
  return new Promise((resolve) => setImmediate(resolve));
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function questionRow(
  id: string,
  options: unknown,
  correctIndex = 0,
  explanation: string | null = null,
): QuizQuestionRow {
  return {
    id,
    questionText: `Soal ${id}`,
    options,
    correctIndex,
    explanation,
    order: 0,
  };
}

function testQuizConfigAndRules() {
  assert.equal(QUIZ_SECONDS_PER_QUESTION, 300);
  assert.equal(QUIZ_SUBMIT_GRACE_SECONDS, 10);
  assert.equal(getQuizDurationSeconds(2), 600);
  assert.equal(getQuizDurationSeconds(1.9), 300);
  assert.equal(getQuizDurationSeconds(0), 0);
  assert.equal(getQuizDurationSeconds(-3), 0);
  assert.equal(getQuizDurationSeconds(Number.NaN), 0);
  assert.equal(getQuizDurationSeconds(Number.POSITIVE_INFINITY), 0);
  assert.equal(getQuizDurationMinutes(2), 10);
  assert.equal(getQuizDurationMinutes(0), 0);

  assert.equal(QUIZ_PASSING_GRADE_PERCENT, 85);
  assert.equal(CERTIFICATE_MIN_QUIZ_SCORE_PERCENT, 85);
  assert.equal(isQuizScorePassing(84.99), false);
  assert.equal(isQuizScorePassing(85), true);
  assert.equal(isQuizScorePassing(100), true);
  assert.equal(isQuizScorePassing(0), false);
  assert.equal(isQuizScorePassing(-10), false);
}

function testQuizSessionHelpers() {
  assert.deepEqual(parseQuizOptions(["A", "B", 1, null, "C"]), [
    "A",
    "B",
    "C",
  ]);
  assert.deepEqual(parseQuizOptions("bukan-array"), []);
  assert.deepEqual(parseQuizOptions(null), []);
  assert.deepEqual(parseQuizOptions(["", "B"]), ["", "B"]);

  const questions = [
    questionRow("q1", ["A", "B", "C", 123, null]),
    questionRow("q2", "bukan-array"),
    questionRow("q3", ["X", "Y", "Z", "W"], 2, "Pembahasan q3"),
  ];
  const originalOrder = questions.map((question) => question.id);
  const shuffled = shuffleQuizQuestionOrder(questions);
  assert.equal(shuffled.length, 3);
  assert.deepEqual(
    questions.map((question) => question.id),
    originalOrder,
    "array asli tidak boleh berubah",
  );
  assert.deepEqual(
    shuffled.map((item) => item.questionId).sort(),
    ["q1", "q2", "q3"],
  );
  const shuffledById = new Map(
    shuffled.map((item) => [item.questionId, item]),
  );
  assert.deepEqual(
    [...(shuffledById.get("q1")?.options ?? [])].sort(),
    ["A", "B", "C"],
  );
  assert.deepEqual(shuffledById.get("q2")?.options, []);
  assert.deepEqual(
    [...(shuffledById.get("q3")?.options ?? [])].sort(),
    ["W", "X", "Y", "Z"],
  );
  for (const item of shuffled) {
    assert.deepEqual(Object.keys(item).sort(), ["options", "questionId"]);
  }

  {
    const snapshot = [
      {
        questionId: "q1",
        questionText: "Snapshot Satu",
        options: ["S1", "S2"],
        correctOption: "S1",
        explanation: "Rahasia",
      },
      {
        questionId: "rusak",
        questionText: "Tanpa opsi",
        options: [],
        correctOption: "",
        explanation: null,
      },
      {
        questionId: "q2",
        questionText: "Snapshot Dua",
        options: ["T1", "T2", 99],
        correctOption: "T2",
      },
    ];
    const hydrated = hydrateSessionQuestions(
      [{ questionId: "q1", options: ["A", "B"] }],
      [questionRow("q1", ["A", "B"])],
      snapshot,
    );
    assert.deepEqual(hydrated, [
      {
        id: "q1",
        questionText: "Snapshot Satu",
        options: ["S1", "S2"],
      },
      {
        id: "q2",
        questionText: "Snapshot Dua",
        options: ["T1", "T2"],
      },
    ]);
    assert.deepEqual(Object.keys(hydrated[0] ?? {}).sort(), [
      "id",
      "options",
      "questionText",
    ]);
    const firstOptions = hydrated[0]?.options;
    assert.ok(firstOptions);
    firstOptions.push("DIUBAH");
    assert.deepEqual(snapshot[0]?.options, ["S1", "S2"]);
  }

  {
    const questions = [
      questionRow("q1", ["A", "B", "C"]),
      questionRow("q2", ["D", "E"]),
    ];
    const order = [
      { questionId: "q2", options: ["E", "D"] },
      { questionId: "tidak-ada", options: ["Z"] },
      { questionId: "q1", options: ["A", "B", "X"] },
    ];
    const hydrated = hydrateSessionQuestions(order, questions);
    assert.deepEqual(hydrated, [
      { id: "q2", questionText: "Soal q2", options: ["E", "D"] },
      { id: "q1", questionText: "Soal q1", options: ["A", "B", "C"] },
    ]);

    const emptyStoredOptions = hydrateSessionQuestions(
      [{ questionId: "q1", options: [] }],
      questions,
    );
    assert.deepEqual(emptyStoredOptions, [
      { id: "q1", questionText: "Soal q1", options: ["A", "B", "C"] },
    ]);

    const malformedSnapshot = hydrateSessionQuestions(
      order,
      questions,
      [{ questionId: "q1" }],
    );
    assert.deepEqual(malformedSnapshot, hydrated);
  }

  {
    const questions = [
      questionRow("q1", ["B", "A", 5]),
      questionRow("q2", ["D", "C"]),
    ];
    const fallback = hydrateSessionQuestions(null, questions);
    assert.deepEqual(fallback, [
      { id: "q1", questionText: "Soal q1", options: ["B", "A"] },
      { id: "q2", questionText: "Soal q2", options: ["D", "C"] },
    ]);
    const unknownOrder = hydrateSessionQuestions(
      [{ questionId: "tidak-ada", options: ["Z"] }],
      questions,
    );
    assert.deepEqual(unknownOrder, fallback);
  }

  {
    const startedAt = new Date("2026-06-15T10:00:00.000Z");
    const expiresAt = new Date("2026-06-15T10:01:30.500Z");
    const now = new Date("2026-06-15T10:00:00.000Z");
    const questions = [questionRow("q1", ["A", "B"]), questionRow("q2", ["C", "D"])];
    const payload = buildQuizSessionPayload(
      {
        id: "session-1",
        startedAt,
        expiresAt,
        questionOrder: [
          { questionId: "q2", options: ["D", "C"] },
          { questionId: "q1", options: ["A", "B"] },
        ],
      },
      questions,
      now,
    );
    assert.deepEqual(payload, {
      id: "session-1",
      startedAt: "2026-06-15T10:00:00.000Z",
      expiresAt: "2026-06-15T10:01:30.500Z",
      serverNow: "2026-06-15T10:00:00.000Z",
      remainingSeconds: 91,
      questions: [
        { id: "q2", questionText: "Soal q2", options: ["D", "C"] },
        { id: "q1", questionText: "Soal q1", options: ["A", "B"] },
      ],
    });
    const serialized = JSON.stringify(payload);
    assert.equal(serialized.includes("correctOption"), false);
    assert.equal(serialized.includes("explanation"), false);
    assert.equal(serialized.includes("correctIndex"), false);

    const expiredPayload = buildQuizSessionPayload(
      {
        id: "session-2",
        startedAt,
        expiresAt: new Date("2026-06-15T09:59:59.000Z"),
        questionOrder: null,
        questionSnapshot: [
          {
            questionId: "q1",
            questionText: "Snapshot",
            options: ["A", "B"],
            correctOption: "A",
            explanation: "Rahasia",
          },
        ],
      },
      questions,
      now,
    );
    assert.equal(expiredPayload.remainingSeconds, 0);
    assert.deepEqual(expiredPayload.questions, [
      { id: "q1", questionText: "Snapshot", options: ["A", "B"] },
    ]);
  }

  {
    const expiresAt = new Date("2026-06-15T10:00:00.000Z");
    const graceMs = QUIZ_SUBMIT_GRACE_SECONDS * 1000;
    assert.equal(
      isSessionPastGrace(expiresAt, new Date(expiresAt.getTime() - 1)),
      false,
    );
    assert.equal(
      isSessionPastGrace(expiresAt, new Date(expiresAt.getTime())),
      false,
    );
    assert.equal(
      isSessionPastGrace(expiresAt, new Date(expiresAt.getTime() + graceMs)),
      false,
    );
    assert.equal(
      isSessionPastGrace(
        expiresAt,
        new Date(expiresAt.getTime() + graceMs + 1),
      ),
      true,
    );
  }
}

function testCertificateSnapshots() {
  const template = {
    id: "template-1",
    name: "Template Utama",
    bgImagePath: "templates/latar.png",
    bgWidth: 1200,
    bgHeight: 800,
    layoutConfig: { fields: [{ key: "studentName", x: 100 }] },
  };
  const templateSnapshot = buildCertificateTemplateSnapshot(template);
  assert.deepEqual(templateSnapshot, template);
  assert.notEqual(templateSnapshot, template);
  assert.deepEqual(parseCertificateTemplateSnapshot(templateSnapshot), template);

  const layout = { fields: [{ key: "courseTitle", x: 50, y: 80 }] };
  assert.deepEqual(
    parseCertificateTemplateSnapshot({ ...template, layoutConfig: layout }),
    { ...template, layoutConfig: layout },
  );
  const withoutLayout = { ...template } as Record<string, unknown>;
  delete withoutLayout.layoutConfig;
  assert.deepEqual(parseCertificateTemplateSnapshot(withoutLayout), {
    ...template,
    layoutConfig: null,
  });
  assert.deepEqual(
    parseCertificateTemplateSnapshot({ ...template, ekstra: "abaikan" }),
    template,
  );

  assert.equal(parseCertificateTemplateSnapshot(null), null);
  assert.equal(parseCertificateTemplateSnapshot([]), null);
  assert.equal(parseCertificateTemplateSnapshot("teks"), null);
  assert.equal(
    parseCertificateTemplateSnapshot({ ...template, id: undefined }),
    null,
  );
  assert.equal(
    parseCertificateTemplateSnapshot({ ...template, bgWidth: "1200" }),
    null,
  );
  assert.equal(
    parseCertificateTemplateSnapshot({ ...template, bgHeight: null }),
    null,
  );

  const issuedAt = new Date("2026-06-15T03:04:05.000Z");
  const metadata = buildCertificateMetadataSnapshot({
    studentName: "  Siti Aminah  ",
    courseTitle: " Golang Dasar ",
    certificateCode: " PZP-2026-0001 ",
    issuedAt,
  });
  assert.deepEqual(metadata, {
    studentName: "Siti Aminah",
    courseTitle: "Golang Dasar",
    certificateCode: "PZP-2026-0001",
    issuedAt: "2026-06-15T03:04:05.000Z",
  });
  assert.equal(
    buildCertificateMetadataSnapshot({
      studentName: "Budi",
      courseTitle: "React",
      certificateCode: "PZP-2026-0002",
      issuedAt: "2026-06-15",
    }).issuedAt,
    "2026-06-15",
  );

  const fallback = {
    studentName: "Siswa Cadangan",
    courseTitle: "Kelas Cadangan",
    certificateCode: "PZP-2026-9999",
    issuedAt: "2026-01-01T00:00:00.000Z",
  };
  assert.deepEqual(resolveCertificateMetadataSnapshot(null, fallback), fallback);
  assert.deepEqual(resolveCertificateMetadataSnapshot([], fallback), fallback);
  assert.deepEqual(
    resolveCertificateMetadataSnapshot(
      {
        studentName: "Nama Baru",
        courseTitle: "   ",
        certificateCode: 123,
        issuedAt: "2026-06-15T00:00:00.000Z",
      },
      fallback,
    ),
    {
      studentName: "Nama Baru",
      courseTitle: "Kelas Cadangan",
      certificateCode: "PZP-2026-9999",
      issuedAt: "2026-06-15T00:00:00.000Z",
    },
  );
  assert.equal(
    resolveCertificateMetadataSnapshot({ studentName: "  Spasi  " }, fallback)
      .studentName,
    "  Spasi  ",
  );

  assert.deepEqual(readCertificateArchiveHistory(null), []);
  assert.deepEqual(readCertificateArchiveHistory({}), []);
  const historySource = [{ previousPdfPath: "certificates/a-v2.pdf" }];
  const historyCopy = readCertificateArchiveHistory(historySource);
  assert.deepEqual(historyCopy, historySource);
  assert.notEqual(historyCopy, historySource);
  historyCopy.push({ previousPdfPath: "certificates/a-v3.pdf" });
  assert.equal(historySource.length, 1);
}

function testCertificateVersionAndPaths() {
  assert.equal(
    resolveNextCertificateVersion({
      currentPdfPath: "certificates/PZP-2026-0001.pdf",
      currentImagePath: null,
      archiveHistory: [],
    }),
    2,
  );
  assert.equal(
    resolveNextCertificateVersion({
      currentPdfPath: "certificates/PZP-2026-0001-v1.pdf",
      currentImagePath: "certificates/PZP-2026-0001-v3.png",
      archiveHistory: [],
    }),
    4,
  );
  assert.equal(
    resolveNextCertificateVersion({
      currentPdfPath: "certificates/PZP-2026-0001-v2.png",
      currentImagePath: null,
      archiveHistory: [],
    }),
    3,
  );
  assert.equal(
    resolveNextCertificateVersion({
      currentPdfPath: "certificates/PZP-2026-0001.png",
      currentImagePath: null,
      archiveHistory: [
        null,
        "bukan-objek",
        { previousPdfPath: "certificates/PZP-2026-0001-v7.pdf" },
        { previousImagePath: 42 },
        { imagePath: "certificates/PZP-2026-0001-v5.png" },
        { pdfPath: "certificates/PZP-2026-0001-v2.png" },
      ],
    }),
    8,
  );
  assert.equal(
    resolveNextCertificateVersion({
      currentPdfPath: "certificates/PZP-2026-0001-v0.png",
      currentImagePath: "certificates/PZP-2026-0001-v2.png.bak",
      archiveHistory: [],
    }),
    2,
  );

  assert.equal(
    buildCertificateImageStoragePath("PZP-2026-0001"),
    "certificates/PZP-2026-0001.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("PZP-2026-0001", 2),
    "certificates/PZP-2026-0001-v2.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("PZP-2026-0001", 5),
    "certificates/PZP-2026-0001-v5.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("PZP-2026-0001", 1),
    "certificates/PZP-2026-0001.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("PZP-2026-0001", 0),
    "certificates/PZP-2026-0001.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("PZP-2026-0001", 2.5),
    "certificates/PZP-2026-0001.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("  PZP/2026:0001  "),
    "certificates/PZP-2026-0001.png",
  );
  assert.equal(
    buildCertificateImageStoragePath(""),
    "certificates/sertifikat.png",
  );
  assert.equal(
    buildCertificateImageStoragePath("---", 3),
    "certificates/sertifikat-v3.png",
  );
  const traversal = buildCertificateImageStoragePath("../keluar");
  assert.equal(traversal, "certificates/..-keluar.png");
  assert.equal(traversal.split("/").length, 2);
}

async function testCertificateRenderQueue() {
  const previousConcurrency =
    process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY;

  const defaultError = new CertificateRenderQueueError("Antrean penuh");
  assert.equal(defaultError.name, "CertificateRenderQueueError");
  assert.equal(defaultError.status, 503);
  assert.equal(defaultError.retryAfterSeconds, 10);
  assert.equal(defaultError.message, "Antrean penuh");

  try {
    delete process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY;

    {
      const order: string[] = [];
      let active = 0;
      let maxActive = 0;
      const run = (name: string, gate?: Promise<void>) =>
        withCertificateRenderSlot(async () => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          order.push(`start:${name}`);
          try {
            if (gate) {
              await gate;
            }
            return name;
          } finally {
            order.push(`end:${name}`);
            active -= 1;
          }
        });

      const firstGate = deferred<void>();
      const first = run("first", firstGate.promise);
      const second = run("second");
      let results: Array<PromiseSettledResult<string>> = [];
      try {
        await flushImmediate();
        assert.deepEqual(order, ["start:first"]);
      } finally {
        firstGate.resolve();
        results = await Promise.allSettled([first, second]);
      }
      assert.deepEqual(
        results.map((result) =>
          result.status === "fulfilled" ? result.value : null,
        ),
        ["first", "second"],
      );
      assert.equal(maxActive, 1);
      assert.deepEqual(order, [
        "start:first",
        "end:first",
        "start:second",
        "end:second",
      ]);
    }

    {
      const events: string[] = [];
      const failing = withCertificateRenderSlot(async () => {
        events.push("gagal:mulai");
        throw new Error("render gagal");
      });
      const after = withCertificateRenderSlot(async () => {
        events.push("sesudah:mulai");
        return "ok";
      });
      await assert.rejects(failing, /render gagal/);
      assert.equal(await after, "ok");
      assert.deepEqual(events, ["gagal:mulai", "sesudah:mulai"]);
    }

    {
      process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY = "2";
      const started: string[] = [];
      const gateOne = deferred<void>();
      const gateTwo = deferred<void>();
      const run = (name: string, gate: Promise<void>) =>
        withCertificateRenderSlot(async () => {
          started.push(name);
          await gate;
          return name;
        });
      const one = run("satu", gateOne.promise);
      const two = run("dua", gateTwo.promise);
      const three = run("tiga", Promise.resolve());
      let results: Array<PromiseSettledResult<string>> = [];
      try {
        await flushImmediate();
        assert.deepEqual(started, ["satu", "dua"]);
      } finally {
        gateOne.resolve();
        gateTwo.resolve();
        results = await Promise.allSettled([one, two, three]);
      }
      assert.deepEqual(
        results.map((result) =>
          result.status === "fulfilled" ? result.value : null,
        ),
        ["satu", "dua", "tiga"],
      );
      assert.deepEqual(started, ["satu", "dua", "tiga"]);
    }

    {
      process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY = "99";
      const gates = Array.from({ length: 5 }, () => deferred<void>());
      const started: number[] = [];
      const tasks = gates.map((gate, index) =>
        withCertificateRenderSlot(async () => {
          started.push(index);
          await gate.promise;
          return index;
        }),
      );
      let results: Array<PromiseSettledResult<number>> = [];
      try {
        await flushImmediate();
        assert.deepEqual(started, [0, 1, 2, 3]);
      } finally {
        for (const gate of gates) {
          gate.resolve();
        }
        results = await Promise.allSettled(tasks);
      }
      assert.deepEqual(
        results.map((result) =>
          result.status === "fulfilled" ? result.value : null,
        ),
        [0, 1, 2, 3, 4],
      );
      assert.deepEqual(started, [0, 1, 2, 3, 4]);
    }

    {
      process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY = "bukan-angka";
      const gate = deferred<void>();
      const started: number[] = [];
      const first = withCertificateRenderSlot(async () => {
        started.push(1);
        await gate.promise;
        return 1;
      });
      const second = withCertificateRenderSlot(async () => {
        started.push(2);
        return 2;
      });
      let results: Array<PromiseSettledResult<number>> = [];
      try {
        await flushImmediate();
        assert.deepEqual(started, [1]);
      } finally {
        gate.resolve();
        results = await Promise.allSettled([first, second]);
      }
      assert.deepEqual(
        results.map((result) =>
          result.status === "fulfilled" ? result.value : null,
        ),
        [1, 2],
      );
    }

    {
      delete process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY;
      const gate = deferred<void>();
      const started: number[] = [];
      const running = withCertificateRenderSlot(async () => {
        started.push(0);
        await gate.promise;
        return 0;
      });
      const queued = Array.from({ length: 12 }, (_, index) =>
        withCertificateRenderSlot(async () => {
          const number = index + 1;
          started.push(number);
          return number;
        }),
      );
      let results: Array<PromiseSettledResult<number>> = [];
      try {
        await assert.rejects(
          withCertificateRenderSlot(async () => 99),
          (error: unknown) => {
            assert.ok(error instanceof CertificateRenderQueueError);
            assert.equal(error.status, 503);
            assert.equal(error.retryAfterSeconds, 10);
            assert.match(error.message, /antrean pembuatan sertifikat/i);
            return true;
          },
        );
      } finally {
        gate.resolve();
        results = await Promise.allSettled([running, ...queued]);
      }
      assert.deepEqual(
        results.map((result) =>
          result.status === "fulfilled" ? result.value : null,
        ),
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      );
      assert.deepEqual(started, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    }
  } finally {
    if (previousConcurrency === undefined) {
      delete process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY;
    } else {
      process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY = previousConcurrency;
    }
  }
}

async function main() {
  testQuizConfigAndRules();
  testQuizSessionHelpers();
  testCertificateSnapshots();
  testCertificateVersionAndPaths();
  await testCertificateRenderQueue();
  console.log("quiz-certificate-core: semua pengujian lulus");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
