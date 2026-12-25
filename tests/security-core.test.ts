import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  resetRateLimitStoreForTests,
} from "../src/lib/security/rate-limit";
import {
  ensureRequestBodyWithinLimit,
  readFormDataBodyLimited,
  readJsonBodyLimited,
  requireSameOrigin,
} from "../src/lib/security/http";
import {
  deleteStorageFile,
  isStorageFileNotFoundError,
  normalizeStoragePath,
  readStorageFile,
  resolveStoragePath,
  statStorageFile,
  writeStorageFile,
} from "../src/lib/storage";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function expectReject(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof Error, "error harus berupa Error");
    assert.match(error.message, pattern);
    return true;
  });
}

async function readJsonError(response: Response) {
  return (await response.json()) as { error?: string };
}

async function testRateLimit() {
  resetRateLimitStoreForTests();

  const options = { key: "test:limit", limit: 3, windowMs: 60_000 };
  assert.deepEqual(checkRateLimit(options), {
    allowed: true,
    remaining: 2,
    retryAfterSeconds: 0,
  });
  assert.deepEqual(checkRateLimit(options), {
    allowed: true,
    remaining: 1,
    retryAfterSeconds: 0,
  });
  assert.deepEqual(checkRateLimit(options), {
    allowed: true,
    remaining: 0,
    retryAfterSeconds: 0,
  });

  const blocked = checkRateLimit(options);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(
    blocked.retryAfterSeconds >= 1 && blocked.retryAfterSeconds <= 60,
    "retryAfterSeconds harus dalam rentang jendela",
  );

  const otherKey = checkRateLimit({
    key: "test:limit-lain",
    limit: 1,
    windowMs: 60_000,
  });
  assert.equal(otherKey.allowed, true);

  resetRateLimitStoreForTests();
  assert.equal(checkRateLimit(options).allowed, true);

  const windowOptions = { key: "test:window", limit: 1, windowMs: 25 };
  assert.equal(checkRateLimit(windowOptions).allowed, true);
  assert.equal(checkRateLimit(windowOptions).allowed, false);
  await sleep(45);
  assert.equal(checkRateLimit(windowOptions).allowed, true);

  resetRateLimitStoreForTests();

  const response = rateLimitResponse(17);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "17");
  const payload = await readJsonError(response);
  assert.match(payload.error ?? "", /Terlalu banyak permintaan/);

  const requestWithHeaders = (headers: Record<string, string>) =>
    new Request("http://localhost:3000/api/uji", { headers });

  assert.equal(getClientIp(requestWithHeaders({})), "unknown");
  assert.equal(
    getClientIp(
      requestWithHeaders({ "x-forwarded-for": "203.0.113.5, 198.51.100.7" }),
    ),
    "198.51.100.7",
  );
  assert.equal(
    getClientIp(
      requestWithHeaders({
        "x-forwarded-for": "203.0.113.5, bukan-ip",
      }),
    ),
    "203.0.113.5",
  );
  assert.equal(
    getClientIp(
      requestWithHeaders({ "x-forwarded-for": "2001:DB8::1" }),
    ),
    "2001:db8::1",
  );
  assert.equal(
    getClientIp(
      requestWithHeaders({ "x-forwarded-for": "[2001:db8::1]" }),
    ),
    "2001:db8::1",
  );
  assert.equal(
    getClientIp(
      requestWithHeaders({ "x-forwarded-for": "bukan-ip-sama-sekali" }),
    ),
    "unknown",
  );
  assert.equal(
    getClientIp(
      requestWithHeaders({
        "x-forwarded-for": "203.0.113.9",
        "x-real-ip": "192.0.2.44",
      }),
    ),
    "203.0.113.9",
  );
  const realIpExpected =
    process.env.TRUST_X_REAL_IP === "true" ? "192.0.2.44" : "unknown";
  assert.equal(
    getClientIp(requestWithHeaders({ "x-real-ip": "192.0.2.44" })),
    realIpExpected,
  );
}

async function testHttpGuards() {
  const sameOriginRequest = (headers: Record<string, string> = {}) =>
    new Request("http://localhost:3000/api/uji", { headers });

  assert.equal(requireSameOrigin(sameOriginRequest()), null);
  assert.equal(
    requireSameOrigin(
      sameOriginRequest({ origin: "http://localhost:3000" }),
    ),
    null,
  );
  assert.equal(
    requireSameOrigin(
      sameOriginRequest({ referer: "http://localhost:3000/checkout" }),
    ),
    null,
  );

  const crossOrigin = requireSameOrigin(
    sameOriginRequest({ origin: "https://jahat.example" }),
  );
  assert.ok(crossOrigin, "origin lintas asal harus ditolak");
  assert.equal(crossOrigin.status, 403);
  assert.match((await readJsonError(crossOrigin)).error ?? "", /lintas asal/);

  const invalidOrigin = requireSameOrigin(
    sameOriginRequest({ origin: "null" }),
  );
  assert.equal(invalidOrigin?.status, 403);

  const crossReferer = requireSameOrigin(
    sameOriginRequest({ referer: "https://jahat.example/form" }),
  );
  assert.equal(crossReferer?.status, 403);

  for (const site of ["cross-site", "same-site"]) {
    const response = requireSameOrigin(
      sameOriginRequest({ "sec-fetch-site": site }),
    );
    assert.equal(response?.status, 403, `sec-fetch-site ${site} ditolak`);
  }
  for (const site of ["same-origin", "none"]) {
    assert.equal(
      requireSameOrigin(sameOriginRequest({ "sec-fetch-site": site })),
      null,
    );
  }

  const previousAuthUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://app.example.id";
  try {
    assert.equal(
      requireSameOrigin(
        sameOriginRequest({ origin: "https://app.example.id" }),
      ),
      null,
    );
    const rejected = requireSameOrigin(
      sameOriginRequest({ origin: "https://lain.example.id" }),
    );
    assert.equal(rejected?.status, 403);
  } finally {
    if (previousAuthUrl === undefined) {
      delete process.env.BETTER_AUTH_URL;
    } else {
      process.env.BETTER_AUTH_URL = previousAuthUrl;
    }
  }

  const within = new Request("http://localhost:3000/api/uji", {
    method: "POST",
    body: '{"nama":"Siti"}',
  });
  assert.equal(await ensureRequestBodyWithinLimit(within, 64), null);
  assert.equal(await within.text(), '{"nama":"Siti"}');

  const exactLimit = await ensureRequestBodyWithinLimit(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      body: "12345678",
    }),
    8,
  );
  assert.equal(exactLimit, null);

  const overLimit = await ensureRequestBodyWithinLimit(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      headers: { "content-length": "9" },
      body: "123456789",
    }),
    8,
  );
  assert.ok(overLimit);
  assert.equal(overLimit.status, 413);
  assert.match(
    (await readJsonError(overLimit)).error ?? "",
    /terlalu besar/,
  );

  const chunkedBody = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("1234"));
      controller.enqueue(new TextEncoder().encode("56789"));
      controller.close();
    },
  });
  let chunkedTimer: ReturnType<typeof setTimeout> | undefined;
  const chunkedOverLimit = await Promise.race([
    ensureRequestBodyWithinLimit(
      new Request("http://localhost:3000/api/uji", {
        method: "POST",
        body: chunkedBody,
        duplex: "half",
      } as RequestInit),
      8,
    ),
    new Promise<never>((_, reject) => {
      chunkedTimer = setTimeout(() => {
        reject(new Error("ensureRequestBodyWithinLimit menggantung pada body chunked"));
      }, 2_000);
    }),
  ]);
  if (chunkedTimer) {
    clearTimeout(chunkedTimer);
  }
  assert.ok(chunkedOverLimit);
  assert.equal(chunkedOverLimit.status, 413);

  const validJson = await readJsonBodyLimited<{ nama: string }>(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      body: '{"nama":"Budi"}',
    }),
    128,
  );
  assert.equal(validJson.ok, true);
  if (validJson.ok) {
    assert.deepEqual(validJson.data, { nama: "Budi" });
  }

  const invalidJson = await readJsonBodyLimited(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      body: "{tidak valid",
    }),
    128,
  );
  assert.equal(invalidJson.ok, false);
  if (!invalidJson.ok) {
    assert.equal(invalidJson.response.status, 400);
    assert.match(
      (await readJsonError(invalidJson.response)).error ?? "",
      /tidak valid/,
    );
  }

  const oversizedJson = await readJsonBodyLimited(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      body: JSON.stringify({ isi: "x".repeat(200) }),
    }),
    64,
  );
  assert.equal(oversizedJson.ok, false);
  if (!oversizedJson.ok) {
    assert.equal(oversizedJson.response.status, 413);
  }

  const emptyJson = await readJsonBodyLimited(
    new Request("http://localhost:3000/api/uji", { method: "POST" }),
    64,
  );
  assert.equal(emptyJson.ok, false);
  if (!emptyJson.ok) {
    assert.equal(emptyJson.response.status, 400);
  }

  const form = new FormData();
  form.set("judul", "Materi Uji");
  const validForm = await readFormDataBodyLimited(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      body: form,
    }),
    4096,
  );
  assert.equal(validForm.ok, true);
  if (validForm.ok) {
    assert.equal(validForm.formData.get("judul"), "Materi Uji");
  }

  const oversizedForm = await readFormDataBodyLimited(
    new Request("http://localhost:3000/api/uji", {
      method: "POST",
      body: form,
    }),
    32,
  );
  assert.equal(oversizedForm.ok, false);
  if (!oversizedForm.ok) {
    assert.equal(oversizedForm.response.status, 413);
  }
}

async function testStorage() {
  const originalRoot = process.env.STORAGE_ROOT;
  const tempBase = await fs.mkdtemp(
    path.join(os.tmpdir(), "pzp-storage-test-"),
  );
  const storageRoot = path.join(tempBase, "storage");
  const outsideDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "pzp-storage-outside-"),
  );
  await fs.mkdir(storageRoot, { recursive: true });
  process.env.STORAGE_ROOT = storageRoot;

  try {
    assert.equal(
      normalizeStoragePath("proofs/bukti-transfer.png"),
      "proofs/bukti-transfer.png",
    );
    assert.equal(
      normalizeStoragePath("\\articles\\foto.png"),
      "articles/foto.png",
    );
    assert.equal(
      normalizeStoragePath("/certificates/sertifikat.png"),
      "certificates/sertifikat.png",
    );

    const rejectedPaths: Array<[string, RegExp]> = [
      ["", /tidak valid/],
      ["proofs/\0rusak.png", /tidak valid/],
      ["../proofs/a.png", /tidak aman/],
      ["proofs/../articles/a.png", /tidak aman/],
      ["proofs/./a.png", /tidak aman/],
      ["proofs//a.png", /tidak aman/],
      ["proofs/", /tidak aman/],
      ["public/a.png", /tidak dikenal/],
    ];
    for (const [candidate, pattern] of rejectedPaths) {
      assert.throws(
        () => normalizeStoragePath(candidate),
        pattern,
        `path ${JSON.stringify(candidate)} harus ditolak`,
      );
    }

    const resolved = resolveStoragePath("proofs/bukti-transfer.png");
    assert.equal(
      resolved,
      path.resolve(storageRoot, "proofs/bukti-transfer.png"),
    );
    assert.ok(resolved.startsWith(`${storageRoot}${path.sep}`));

    const relative = "proofs/bukti-transfer.png";
    const contents = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    assert.equal(await writeStorageFile(relative, contents), relative);
    assert.deepEqual(await readStorageFile(relative), contents);

    const metadata = await statStorageFile(relative);
    assert.ok(metadata);
    assert.equal(
      metadata.absolutePath,
      path.resolve(storageRoot, relative),
    );
    assert.equal(metadata.stats.isFile(), true);
    assert.equal(metadata.stats.size, contents.byteLength);

    const nested = "articles/2026/foto.png";
    await writeStorageFile(nested, "isi-nested");
    assert.equal((await readStorageFile(nested)).toString("utf8"), "isi-nested");

    await deleteStorageFile(relative);
    assert.equal(await statStorageFile(relative), null);
    await expectReject(readStorageFile(relative), /ENOENT/);
    try {
      await readStorageFile(relative);
      assert.fail("file yang dihapus seharusnya tidak bisa dibaca");
    } catch (error) {
      assert.equal(isStorageFileNotFoundError(error), true);
    }
    await deleteStorageFile(relative);

    assert.equal(await statStorageFile("proofs/tidak-ada.png"), null);
    await deleteStorageFile("proofs/tidak-ada.png");

    await expectReject(
      writeStorageFile("../keluar.txt", "x"),
      /tidak aman/,
    );
    await expectReject(
      writeStorageFile("proofs/../../keluar.txt", "x"),
      /tidak aman/,
    );
    await expectReject(
      writeStorageFile("public/keluar.txt", "x"),
      /tidak dikenal/,
    );
    await expectReject(
      readStorageFile("../keluar.txt"),
      /tidak aman/,
    );
    assert.equal(
      await fs
        .access(path.join(outsideDirectory, "keluar.txt"))
        .then(() => true)
        .catch(() => false),
      false,
    );

    const outsideSecret = path.join(outsideDirectory, "rahasia.txt");
    await fs.writeFile(outsideSecret, "rahasia");
    await fs.mkdir(path.join(storageRoot, "proofs"), { recursive: true });
    await fs.mkdir(path.join(storageRoot, "articles"), { recursive: true });

    const fileSymlink = path.join(storageRoot, "proofs", "bocor.txt");
    await fs.symlink(outsideSecret, fileSymlink);
    await expectReject(readStorageFile("proofs/bocor.txt"), /symlink/);
    await expectReject(
      writeStorageFile("proofs/bocor.txt", "timpa"),
      /symlink/,
    );
    await expectReject(deleteStorageFile("proofs/bocor.txt"), /symlink/);
    assert.equal(await fs.readFile(outsideSecret, "utf8"), "rahasia");

    const directorySymlink = path.join(
      storageRoot,
      "proofs",
      "direktori-tautan",
    );
    await fs.symlink(outsideDirectory, directorySymlink);
    await expectReject(
      writeStorageFile("proofs/direktori-tautan/baru.txt", "x"),
      /symlink/,
    );
    await expectReject(
      readStorageFile("proofs/direktori-tautan/rahasia.txt"),
      /symlink/,
    );
    assert.equal(
      await fs
        .access(path.join(outsideDirectory, "baru.txt"))
        .then(() => true)
        .catch(() => false),
      false,
    );

    await fs.writeFile(path.join(storageRoot, "articles", "asli.png"), "asli");
    await fs.symlink(
      path.join(storageRoot, "articles"),
      path.join(storageRoot, "certificates"),
    );
    await expectReject(
      readStorageFile("certificates/asli.png"),
      /symlink/,
    );
    await expectReject(
      writeStorageFile("certificates/baru.png", "x"),
      /symlink/,
    );
    await expectReject(
      deleteStorageFile("certificates/asli.png"),
      /symlink/,
    );

    assert.equal(isStorageFileNotFoundError({ code: "ENOENT" }), true);
    assert.equal(isStorageFileNotFoundError({ code: "ENOTDIR" }), true);
    assert.equal(isStorageFileNotFoundError({ code: "EACCES" }), false);
    assert.equal(isStorageFileNotFoundError(null), false);
  } finally {
    if (originalRoot === undefined) {
      delete process.env.STORAGE_ROOT;
    } else {
      process.env.STORAGE_ROOT = originalRoot;
    }
    await fs.rm(tempBase, { recursive: true, force: true });
    await fs.rm(outsideDirectory, { recursive: true, force: true });
  }
}

async function main() {
  await testRateLimit();
  await testHttpGuards();
  await testStorage();
  console.log("security-core: semua pengujian lulus");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
