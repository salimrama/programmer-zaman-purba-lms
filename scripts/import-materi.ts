import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { CardTheme } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";
import { countPdfPages } from "@/lib/slide-converter/libreoffice";
import {
  deleteStorageFile,
  ensureStorageDirectories,
  getStorageRoot,
  resolveStoragePath,
  validateFileUpload,
  writeStorageFile,
} from "@/lib/storage";

const CERT_COORD_CONFIG = {
  name: { x: 300, y: 230, size: 28 },
  course: { x: 300, y: 280, size: 18 },
  date: { x: 140, y: 370, size: 12 },
  code: { x: 420, y: 370, size: 12 },
};

interface ClassDefinition {
  folder: string;
  title: string;
  slug: string;
  category: string;
  theme: CardTheme;
  prefix: string;
  description: string;
  chapterTitles: string[];
}

interface QuizQuestionInput {
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface PreparedVideo {
  title: string;
  order: number;
  durationSeconds: number;
  relativePath: string;
}

interface PreparedSlide {
  title: string;
  order: number;
  relativePath: string;
  pages: number;
  sizeBytes: number;
}

interface PreparedQuiz {
  title: string;
  order: number;
  questions: QuizQuestionInput[];
}

interface PreparedChapter {
  order: number;
  title: string;
  videos: PreparedVideo[];
  slide: PreparedSlide | null;
  quiz: PreparedQuiz | null;
}

const CLASS_DEFINITIONS: ClassDefinition[] = [
  {
    folder: "css dasar",
    title: "CSS Dasar",
    slug: "css-dasar",
    category: "Fundamental",
    theme: "PURPLE",
    prefix: "PZP-CSS-2026",
    description:
      "Kelas CSS Dasar membahas cara menghias dan mengatur tata letak halaman web menggunakan Cascading Style Sheets. Materi mencakup selector, warna, tipografi, background, box model, border, pseudo-class, styling tabel dan form, hingga cascade dan layer. Cocok sebagai fondasi styling web modern.",
    chapterTitles: [
      "Bab 1 — Pengenalan & Persiapan CSS",
      "Bab 2 — Comment & Selector CSS",
      "Bab 3 — Color, Text, Font & Background",
      "Bab 4 — Box Model, Border & Debugging",
      "Bab 5 — Background Image, Opacity, Unit & Overflow",
      "Bab 6 — Pseudo Elements & Pseudo Classes",
      "Bab 7 — Link, List, Table & Form",
      "Bab 8 — Content, Counter & Filter",
      "Bab 9 — Import, Cascade, Layer & Penutup",
    ],
  },
  {
    folder: "git dasar",
    title: "Git Dasar",
    slug: "git-dasar",
    category: "Tools",
    theme: "CORAL",
    prefix: "PZP-GIT-2026",
    description:
      "Kelas Git Dasar membahas pengenalan version control dan pengelolaan riwayat kode menggunakan Git. Materi mencakup konfigurasi, repository, workflow, commit, reset, amend, revert, ignore, blame, dan alias. Ditujukan untuk membangun kebiasaan versioning yang rapi dan aman.",
    chapterTitles: [
      "Bab 1 — Pengenalan Version Control & Git",
      "Bab 2 — Konfigurasi, Repository, Workflow & Hash",
      "Bab 3 — Mengelola File & Membatalkan Perubahan",
      "Bab 4 — Riwayat Commit, Perbandingan & Rename",
      "Bab 5 — Mengelola & Memulihkan Commit",
      "Bab 6 — Ignore, Blame, Alias & Penutup",
    ],
  },
  {
    folder: "html dasar",
    title: "HTML Dasar",
    slug: "html-dasar",
    category: "Fundamental",
    theme: "LIME",
    prefix: "PZP-HTML-2026",
    description:
      "Kelas HTML Dasar membahas struktur dan elemen dasar halaman web menggunakan HTML. Materi mencakup heading, paragraf, list, link, gambar, tabel, multimedia, semantic HTML, hingga tampilan responsif. Cocok untuk pemula yang ingin memahami fondasi web.",
    chapterTitles: [
      "Bab 1 — Pengenalan Web & HTML",
      "Bab 2 — Persiapan & Project Pertama",
      "Bab 3 — Teks, Gaya & Format Dasar",
      "Bab 4 — List, Link & Gambar",
      "Bab 5 — Kode, Emoji, Head & Struktur Elemen",
      "Bab 6 — Multimedia, HTML5 & Inline Frame",
      "Bab 7 — Table, Semantic & Layout",
      "Bab 8 — Responsive, ID & Penutup",
    ],
  },
  {
    folder: "java dasar",
    title: "Java Dasar",
    slug: "java-dasar",
    category: "Pemrograman",
    theme: "CORAL",
    prefix: "PZP-JAVA-2026",
    description:
      "Kelas Java Dasar memperkenalkan pemrograman Java mulai dari instalasi dan program Hello World. Materi mencakup tipe data, variable, array, operator, percabangan, perulangan, method, recursive, dan scope. Cocok sebagai fondasi pemrograman berorientasi objek.",
    chapterTitles: [
      "Bab 1 — Pengenalan, Instalasi & Hello World",
      "Bab 2 — Tipe Data Primitif & String",
      "Bab 3 — Variable, Tipe Data Bukan Primitif & Array",
      "Bab 4 — Operasi & Expression/Statement/Block",
      "Bab 5 — Percabangan (If, Switch & Ternary)",
      "Bab 6 — Perulangan (Loop & For Each)",
      "Bab 7 — Method Dasar & Lanjutan",
      "Bab 8 — Scope, Komentar & Penutup",
    ],
  },
  {
    folder: "javascript dasar",
    title: "JavaScript Dasar",
    slug: "javascript-dasar",
    category: "Pemrograman",
    theme: "LIME",
    prefix: "PZP-JS-2026",
    description:
      "Kelas JavaScript Dasar membahas dasar pemrograman JavaScript untuk pengembangan web. Materi mencakup tipe data, variabel, operator, array, object, percabangan, perulangan, function, scope, closure, dan object method. Cocok untuk pemula yang ingin menguasai logika JavaScript modern.",
    chapterTitles: [
      "Bab 1 — Pengenalan & Program Pertama",
      "Bab 2 — Tipe Data Dasar & Variabel",
      "Bab 3 — Operator Dasar, Console & Konversi",
      "Bab 4 — Struktur Data: Array & Object",
      "Bab 5 — Percabangan, Popup & Tipe Khusus",
      "Bab 6 — Operator Lanjutan & Logika Boolean",
      "Bab 7 — Perulangan (Loop) & With Statement",
      "Bab 8 — Function Dasar & Parameter",
      "Bab 9 — Function Lanjutan, Scope & Closure",
      "Bab 10 — Object Method, Destructuring, Debugging & Penutup",
    ],
  },
  {
    folder: "laravel dasar",
    title: "Laravel Dasar",
    slug: "laravel-dasar",
    category: "Framework",
    theme: "CORAL",
    prefix: "PZP-LARAVEL-2026",
    description:
      "Kelas Laravel Dasar membahas framework PHP Laravel mulai dari instalasi dan struktur project. Materi mencakup request lifecycle, service container, routing, view, controller, request, file storage, response, middleware, session, dan error handling. Cocok untuk pengembang web yang ingin membangun aplikasi Laravel secara terstruktur.",
    chapterTitles: [
      "Bab 1 — Pengenalan, Instalasi & Dasar Project",
      "Bab 2 — Request Lifecycle, Testing & Konfigurasi",
      "Bab 3 — Arsitektur Inti Laravel",
      "Bab 4 — Routing, View & Static File",
      "Bab 5 — Controller & Request Input",
      "Bab 6 — File Storage & File Upload",
      "Bab 7 — Response, Encryption, Cookie & Redirect",
      "Bab 8 — Middleware, CSRF, Route Group & URL Generation",
      "Bab 9 — Session, Error Handling, Maintenance & Penutup",
    ],
  },
  {
    folder: "nodejs dasar",
    title: "Node.js Dasar",
    slug: "nodejs-dasar",
    category: "Pemrograman",
    theme: "LIME",
    prefix: "PZP-NODE-2026",
    description:
      "Kelas Node.js Dasar membahas cara menjalankan JavaScript di sisi server menggunakan Node.js. Materi mencakup arsitektur Node.js, standard library, modules, file system, events, buffer, stream, HTTP client/server, worker threads, dan cluster. Cocok untuk memahami pengembangan backend JavaScript.",
    chapterTitles: [
      "Bab 1 — Pengenalan NodeJS & Arsitektur Web",
      "Bab 2 — Instalasi, Hello World & REPL",
      "Bab 3 — Standard Library, Modules & Async",
      "Bab 4 — OS, Path, File System & Debugger",
      "Bab 5 — DNS, Events, Globals, Process & Readline",
      "Bab 6 — Report, Buffer, Stream & Timer",
      "Bab 7 — Net, URL, Util, Zlib & Console",
      "Bab 8 — Worker Threads & HTTP (Client & Server)",
      "Bab 9 — Cluster & Penutup",
    ],
  },
  {
    folder: "php dasar",
    title: "PHP Dasar",
    slug: "php-dasar",
    category: "Pemrograman",
    theme: "PURPLE",
    prefix: "PZP-PHP-2026",
    description:
      "Kelas PHP Dasar membahas dasar pemrograman PHP untuk pengembangan web. Materi mencakup tipe data, variabel, constant, operator, percabangan, perulangan, function, built-in function, require/include, dan variable scope. Cocok sebagai fondasi pengembangan aplikasi PHP.",
    chapterTitles: [
      "Bab 1 — Pengenalan, Persiapan & Hello World",
      "Bab 2 — Tipe Data, Variabel & Constant",
      "Bab 3 — Operator & Ekspresi",
      "Bab 4 — Manipulasi String & Percabangan",
      "Bab 5 — Perulangan (Loop)",
      "Bab 6 — Function Dasar",
      "Bab 7 — Function Lanjutan",
      "Bab 8 — Komentar & Built-in Function",
      "Bab 9 — Require, Include, Scope & Penutup",
    ],
  },
  {
    folder: "postgresql database",
    title: "PostgreSQL Database",
    slug: "postgresql-database",
    category: "Database",
    theme: "PURPLE",
    prefix: "PZP-PG-2026",
    description:
      "Kelas PostgreSQL Database membahas pengelolaan basis data relasional menggunakan PostgreSQL. Materi mencakup instalasi, tipe data, table, CRUD, filtering, fungsi, constraint, index, relasi, join, subquery, transaction, locking, schema, user management, dan backup/restore. Cocok untuk membangun fondasi administrasi dan query database.",
    chapterTitles: [
      "Bab 1 — Pengenalan Basis Data & Instalasi PostgreSQL",
      "Bab 2 — Tipe Data di PostgreSQL",
      "Bab 3 — Table & Operasi CRUD Dasar",
      "Bab 4 — Filtering, Sorting & Paginasi",
      "Bab 5 — Fungsi, Auto Increment & Sequence",
      "Bab 6 — Constraint, Index & Full Text Search",
      "Bab 7 — Relasi Tabel & Join",
      "Bab 8 — Subqueries & Set Operator",
      "Bab 9 — Transaction & Locking",
      "Bab 10 — Schema, User Management, Backup/Restore & Penutup",
    ],
  },
  {
    folder: "python dasar",
    title: "Python Dasar",
    slug: "python-dasar",
    category: "Pemrograman",
    theme: "LIME",
    prefix: "PZP-PY-2026",
    description:
      "Kelas Python Dasar membahas dasar pemrograman Python mulai dari pengenalan dan program Hello Python. Materi mencakup variabel, tipe data, string, operator, kontrol alur, perulangan, struktur data, function, penanganan error, file I/O, dan aplikasi sederhana. Cocok untuk pemula yang ingin belajar Python secara bertahap.",
    chapterTitles: [
      "Bab 1 — Pendahuluan & Pengenalan Python",
      "Bab 2 — Program Hello Python",
      "Bab 3 — Variabel dan Tipe Data",
      "Bab 4 — String dan Manipulasi String",
      "Bab 5 — Operator",
      "Bab 6 — Kontrol Alur Program",
      "Bab 7 — Perulangan",
      "Bab 8 — Struktur Data",
      "Bab 9 — Function",
      "Bab 10 — Penanganan Error",
      "Bab 11 — File Input Output",
      "Bab 12 — Aplikasi Kalkulator Sederhana",
      "Bab 13 — Aplikasi Permainan Tebak Angka",
      "Bab 14 — Aplikasi Ujian Sekolah & Penutup",
    ],
  },
];

const WORD_REPLACEMENTS: Record<string, string> = {
  html: "HTML",
  css: "CSS",
  js: "JS",
  dom: "DOM",
  api: "API",
  http: "HTTP",
  https: "HTTPS",
  json: "JSON",
  sql: "SQL",
  crud: "CRUD",
  oop: "OOP",
  cli: "CLI",
  npm: "NPM",
  php: "PHP",
  csrf: "CSRF",
  url: "URL",
  mvc: "MVC",
  jwt: "JWT",
  rest: "REST",
  ide: "IDE",
  git: "Git",
  nodejs: "Node.js",
  node: "Node",
  javascript: "JavaScript",
  postgresql: "PostgreSQL",
  laravel: "Laravel",
  java: "Java",
  python: "Python",
  os: "OS",
  dns: "DNS",
  repl: "REPL",
  this: "This",
  var: "var",
  typeof: "typeof",
  in: "In",
  zlib: "Zlib",
};

const LOWERCASE_WORDS = new Set([
  "dan",
  "di",
  "ke",
  "dari",
  "untuk",
  "dengan",
  "sebagai",
  "pada",
  "yang",
  "atau",
  "to",
  "of",
  "and",
  "the",
  "a",
  "an",
]);

interface CliOptions {
  sourceRoot: string;
  dryRun: boolean;
}

function printUsage() {
  console.log(`Pemakaian:
  npm run import:materi -- [--source <folder>] [--dry-run]

Tanpa --source, importer membaca folder default:
  <STORAGE_ROOT>/import-materi

Folder sumber harus berisi folder kelas, misalnya:
  "css dasar", "git dasar", ..., "python dasar"
Masing-masing berisi folder "bab 1", "bab 2", dst.`);
}

function parseArgs(argv: string[]): CliOptions {
  let source: string | null = null;
  let dryRun = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--source") {
      const next = argv[index + 1];
      if (!next) throw new Error("Nilai --source wajib diisi");
      source = next;
      index += 1;
      continue;
    }
    throw new Error(`Argumen tidak dikenal: ${arg}`);
  }
  return {
    sourceRoot: path.resolve(source ?? path.join(getStorageRoot(), "import-materi")),
    dryRun,
  };
}

function titleFromFilename(fileName: string) {
  const stem = path.basename(fileName, path.extname(fileName)).replace(/^\d+[-_]?/, "");
  const parts = stem.split(/[-_\s]+/).filter(Boolean);
  const words = parts.map((part, index) => {
    const lower = part.toLowerCase();
    if (WORD_REPLACEMENTS[lower]) return WORD_REPLACEMENTS[lower];
    if (LOWERCASE_WORDS.has(lower) && index > 0) return lower;
    if (/^\d+$/.test(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  });
  return words.join(" ") || "Materi";
}

function cleanVideoName(fileName: string) {
  const stem = path.basename(fileName, path.extname(fileName)).replace(/^\d+[-_]?/, "");
  const safe = stem
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toLowerCase()
    .replace(/^-+|-+$/g, "");
  return safe || "materi";
}

function randomHex8() {
  return randomBytes(4).toString("hex");
}

function makeUniqueStoragePath(prefix: string, suffix: string) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `${prefix}-${randomHex8()}${suffix}`;
    if (!existsSync(resolveStoragePath(candidate))) return candidate;
  }
  throw new Error(`Gagal membuat nama file unik untuk ${prefix}`);
}

function readNumericBoxSize(buffer: Buffer, offset: number) {
  if (offset + 8 > buffer.length) return null;
  let size = buffer.readUInt32BE(offset);
  const headerSize = size === 1 ? 16 : 8;
  if (size === 1) {
    if (offset + 16 > buffer.length) return null;
    const largeSize = buffer.readBigUInt64BE(offset + 8);
    size = largeSize > BigInt(buffer.length - offset) ? buffer.length - offset : Number(largeSize);
  } else if (size === 0) {
    size = buffer.length - offset;
  }
  if (size < headerSize || offset + size > buffer.length) return null;
  return { size, headerSize };
}

function findBox(buffer: Buffer, start: number, end: number, type: string) {
  let offset = start;
  while (offset + 8 <= end) {
    const header = readNumericBoxSize(buffer, offset);
    if (!header) return null;
    const boxType = buffer.toString("ascii", offset + 4, offset + 8);
    if (boxType === type) {
      return {
        start: offset,
        payloadStart: offset + header.headerSize,
        end: offset + header.size,
      };
    }
    offset += header.size;
  }
  return null;
}

function readMp4DurationSeconds(buffer: Buffer) {
  try {
    const moov = findBox(buffer, 0, buffer.length, "moov");
    if (!moov) return 0;
    const mvhd = findBox(buffer, moov.payloadStart, moov.end, "mvhd");
    if (!mvhd) return 0;
    const version = buffer[mvhd.payloadStart];
    if (version === 1) {
      const timescale = buffer.readUInt32BE(mvhd.payloadStart + 20);
      const duration = Number(buffer.readBigUInt64BE(mvhd.payloadStart + 24));
      return timescale > 0 ? duration / timescale : 0;
    }
    const timescale = buffer.readUInt32BE(mvhd.payloadStart + 12);
    const duration = buffer.readUInt32BE(mvhd.payloadStart + 16);
    return timescale > 0 ? duration / timescale : 0;
  } catch {
    return 0;
  }
}

function probeDurationSeconds(filePath: string, buffer: Buffer) {
  const probe = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { encoding: "utf8" },
  );
  if (probe.status === 0) {
    const parsed = Number(probe.stdout.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return readMp4DurationSeconds(buffer);
}

function validateQuiz(jsonValue: unknown): QuizQuestionInput[] | null {
  if (!Array.isArray(jsonValue) || jsonValue.length === 0) return null;
  const questions: QuizQuestionInput[] = [];
  for (const [index, item] of jsonValue.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Soal ke-${index + 1} bukan object`);
    }
    const record = item as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const expected = ["correctIndex", "explanation", "options", "questionText"];
    if (keys.length !== expected.length || keys.some((key, i) => key !== expected[i])) {
      throw new Error(`Soal ke-${index + 1} memiliki key tidak valid`);
    }
    if (typeof record.questionText !== "string" || !record.questionText.trim()) {
      throw new Error(`Soal ke-${index + 1} tidak memiliki questionText`);
    }
    const options = record.options;
    if (
      !Array.isArray(options) ||
      options.length !== 4 ||
      options.some((option) => typeof option !== "string" || !option.trim()) ||
      new Set(options.map((option) => (option as string).trim())).size !== 4
    ) {
      throw new Error(`Soal ke-${index + 1} harus memiliki 4 opsi unik`);
    }
    if (
      typeOfCorrectIndex(record.correctIndex) === false
    ) {
      throw new Error(`Soal ke-${index + 1} memiliki correctIndex tidak valid`);
    }
    if (typeof record.explanation !== "string") {
      throw new Error(`Soal ke-${index + 1} tidak memiliki explanation`);
    }
    questions.push({
      questionText: record.questionText.trim(),
      options: (options as string[]).map((option) => option.trim()),
      correctIndex: record.correctIndex as number,
      explanation: record.explanation.trim(),
    });
  }
  return questions;
}

function typeOfCorrectIndex(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3;
}

async function listBabDirectories(classDir: string) {
  const entries = await fs.readdir(classDir, { withFileTypes: true });
  const babs = entries
    .filter((entry) => entry.isDirectory() && /^bab\s+\d+$/.test(entry.name))
    .map((entry) => ({
      name: entry.name,
      order: Number(entry.name.replace(/^bab\s+/, "")),
    }))
    .sort((a, b) => a.order - b.order);

  for (const [index, bab] of babs.entries()) {
    if (bab.order !== index + 1) {
      throw new Error(`Urutan folder bab tidak berurutan pada ${classDir}`);
    }
  }
  return babs;
}

async function prepareClass(
  definition: ClassDefinition,
  sourceRoot: string,
  dryRun: boolean,
) {
  const classDir = path.join(sourceRoot, definition.folder);
  const babs = await listBabDirectories(classDir);
  if (babs.length === 0) {
    throw new Error(`Tidak ada folder bab pada ${classDir}`);
  }
  if (definition.chapterTitles.length !== babs.length) {
    throw new Error(
      `Jumlah bab ${definition.slug} (${babs.length}) tidak sama dengan metadata (${definition.chapterTitles.length})`,
    );
  }

  const warnings: string[] = [];
  const chapters: PreparedChapter[] = [];
  const createdFiles: string[] = [];

  try {
    for (const bab of babs) {
      const babDir = path.join(classDir, bab.name);
      const entries = await fs.readdir(babDir, { withFileTypes: true });
      const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
      const videos = files.filter((name) => name.toLowerCase().endsWith(".mp4"));
      const pdfs = files.filter((name) => name.toLowerCase().endsWith(".pdf"));
      const quizFiles = files.filter((name) => name === "kuis.json");
      const unknown = files.filter(
        (name) => !name.toLowerCase().endsWith(".mp4") && !name.toLowerCase().endsWith(".pdf") && name !== "kuis.json",
      );
      if (unknown.length > 0) {
        warnings.push(`${definition.slug}/${bab.name}: file tidak dikenal dilewati: ${unknown.join(", ")}`);
      }
      if (pdfs.length > 1) {
        throw new Error(`${definition.slug}/${bab.name}: lebih dari satu PDF (${pdfs.join(", ")})`);
      }

      let order = 0;
      const preparedVideos: PreparedVideo[] = [];
      for (const videoName of videos) {
        order += 1;
        const absolutePath = path.join(babDir, videoName);
        const buffer = await fs.readFile(absolutePath);
        const validation = validateFileUpload("videos", videoName, buffer.byteLength, buffer);
        if (!validation.valid) {
          throw new Error(`${definition.slug}/${bab.name}/${videoName}: ${validation.error}`);
        }
        const rawDuration = probeDurationSeconds(absolutePath, buffer);
        if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
          throw new Error(`${definition.slug}/${bab.name}/${videoName}: durasi video tidak valid`);
        }
        let relativePath = "";
        if (!dryRun) {
          relativePath = makeUniqueStoragePath(
            `videos/${definition.slug}-bab-${String(bab.order).padStart(2, "0")}-${cleanVideoName(videoName)}`,
            ".mp4",
          );
          await writeStorageFile(relativePath, buffer);
          await fs.chmod(resolveStoragePath(relativePath), 0o644);
          createdFiles.push(relativePath);
        }
        preparedVideos.push({
          title: titleFromFilename(videoName),
          order,
          durationSeconds: Math.max(1, Math.round(rawDuration)),
          relativePath,
        });
      }

      let preparedSlide: PreparedSlide | null = null;
      if (pdfs.length === 1) {
        order += 1;
        const pdfName = pdfs[0];
        const absolutePath = path.join(babDir, pdfName);
        const buffer = await fs.readFile(absolutePath);
        const validation = validateFileUpload("slides", pdfName, buffer.byteLength, buffer);
        if (!validation.valid) {
          throw new Error(`${definition.slug}/${bab.name}/${pdfName}: ${validation.error}`);
        }
        const pages = await countPdfPages(buffer);
        if (pages < 1) {
          throw new Error(`${definition.slug}/${bab.name}/${pdfName}: jumlah halaman PDF tidak valid`);
        }
        let relativePath = "";
        if (!dryRun) {
          relativePath = makeUniqueStoragePath(
            `slides/${definition.slug}-bab-${String(bab.order).padStart(2, "0")}-slide`,
            ".pdf",
          );
          await writeStorageFile(relativePath, buffer);
          await fs.chmod(resolveStoragePath(relativePath), 0o644);
          createdFiles.push(relativePath);
        }
        preparedSlide = {
          title: `Slide Materi Bab ${bab.order}`,
          order,
          relativePath,
          pages,
          sizeBytes: buffer.byteLength,
        };
      }

      let preparedQuiz: PreparedQuiz | null = null;
      if (quizFiles.length === 1) {
        let raw: unknown;
        try {
          raw = JSON.parse(await fs.readFile(path.join(babDir, "kuis.json"), "utf8"));
        } catch (error) {
          warnings.push(
            `${definition.slug}/${bab.name}: kuis.json rusak dilewati (${error instanceof Error ? error.message : String(error)})`,
          );
        }
        if (raw !== undefined) {
          try {
            const questions = validateQuiz(raw);
            if (!questions) {
              warnings.push(`${definition.slug}/${bab.name}: kuis.json kosong dilewati`);
            } else {
              order += 1;
              preparedQuiz = {
                title: `Kuis Bab ${bab.order}`,
                order,
                questions,
              };
            }
          } catch (error) {
            warnings.push(
              `${definition.slug}/${bab.name}: kuis.json tidak valid dilewati (${error instanceof Error ? error.message : String(error)})`,
            );
          }
        }
      }

      chapters.push({
        order: bab.order,
        title: definition.chapterTitles[bab.order - 1],
        videos: preparedVideos,
        slide: preparedSlide,
        quiz: preparedQuiz,
      });
    }

    return { chapters, createdFiles, warnings };
  } catch (error) {
    for (const relativePath of createdFiles.reverse()) {
      try {
        await deleteStorageFile(relativePath);
      } catch {
        // Abaikan kegagalan pembersihan file sementara.
      }
    }
    throw error;
  }
}

async function importClass(
  definition: ClassDefinition,
  sourceRoot: string,
  actorId: string,
  dryRun: boolean,
) {
  const existing = await prisma.course.findUnique({
    where: { slug: definition.slug },
    select: { id: true, code: true },
  });
  if (existing) {
    return {
      slug: definition.slug,
      status: "skipped" as const,
      reason: `Course.slug sudah ada (${existing.code})`,
    };
  }
  const prefixOwner = await prisma.course.findFirst({
    where: { certPrefix: definition.prefix, NOT: { slug: definition.slug } },
    select: { slug: true, code: true },
  });
  if (prefixOwner) {
    return {
      slug: definition.slug,
      status: "skipped" as const,
      reason: `certPrefix ${definition.prefix} sudah dipakai ${prefixOwner.slug} (${prefixOwner.code})`,
    };
  }

  const prepared = await prepareClass(definition, sourceRoot, dryRun);
  const videoCount = prepared.chapters.reduce((sum, chapter) => sum + chapter.videos.length, 0);
  const slideCount = prepared.chapters.filter((chapter) => chapter.slide).length;
  const quizCount = prepared.chapters.filter((chapter) => chapter.quiz).length;
  const questionCount = prepared.chapters.reduce((sum, chapter) => sum + (chapter.quiz?.questions.length ?? 0), 0);

  if (dryRun) {
    for (const relativePath of prepared.createdFiles.reverse()) {
      try {
        await deleteStorageFile(relativePath);
      } catch {
        // Tidak ada file yang ditulis saat dry-run.
      }
    }
    return {
      slug: definition.slug,
      status: "dry-run" as const,
      chapters: prepared.chapters.length,
      videos: videoCount,
      slides: slideCount,
      quizzes: quizCount,
      questions: questionCount,
      warnings: prepared.warnings,
    };
  }

  try {
    const imported = await prisma.$transaction(
      async (tx) => {
        const race = await tx.course.findUnique({ where: { slug: definition.slug }, select: { id: true } });
        if (race) {
          return { skipped: true as const };
        }
        const code = await generateCode("KLS", { tx });
        const course = await tx.course.create({
          data: {
            code,
            slug: definition.slug,
            title: definition.title,
            category: definition.category,
            level: "PEMULA",
            price: 139000,
            discountPrice: null,
            status: "DRAFT",
            description: definition.description,
            cardTheme: definition.theme,
            hasCertificateTemplate: false,
            certPrefix: definition.prefix,
            certCoordConfig: CERT_COORD_CONFIG,
            certificateTemplateId: null,
          },
        });

        let bab1MaterialCount = 0;
        for (const chapterDef of prepared.chapters) {
          const chapter = await tx.chapter.create({
            data: {
              courseId: course.id,
              title: chapterDef.title,
              order: chapterDef.order,
            },
          });
          let materialOrder = 0;
          for (const video of chapterDef.videos) {
            materialOrder += 1;
            await tx.material.create({
              data: {
                chapterId: chapter.id,
                title: video.title,
                type: "VIDEO",
                order: materialOrder,
                isFreePreview: chapterDef.order === 1,
                durationSeconds: video.durationSeconds,
                videoSource: "LOCAL",
                videoPathOrUrl: video.relativePath,
              },
            });
            if (chapterDef.order === 1) bab1MaterialCount += 1;
          }
          if (chapterDef.slide) {
            materialOrder += 1;
            await tx.material.create({
              data: {
                chapterId: chapter.id,
                title: chapterDef.slide.title,
                type: "SLIDE",
                order: materialOrder,
                isFreePreview: chapterDef.order === 1,
                slideOriginalPath: chapterDef.slide.relativePath,
                slidePdfPath: chapterDef.slide.relativePath,
                slidePageCount: chapterDef.slide.pages,
                slideFileSizeBytes: chapterDef.slide.sizeBytes,
              },
            });
            if (chapterDef.order === 1) bab1MaterialCount += 1;
          }
          if (chapterDef.quiz) {
            materialOrder += 1;
            const quizMaterial = await tx.material.create({
              data: {
                chapterId: chapter.id,
                title: chapterDef.quiz.title,
                type: "QUIZ",
                order: materialOrder,
                isFreePreview: chapterDef.order === 1,
              },
            });
            await tx.quizQuestion.createMany({
              data: chapterDef.quiz.questions.map((question, index) => ({
                materialId: quizMaterial.id,
                questionText: question.questionText,
                options: question.options,
                correctIndex: question.correctIndex,
                explanation: question.explanation || null,
                order: index + 1,
              })),
            });
            if (chapterDef.order === 1) bab1MaterialCount += 1;
          }
        }

        await tx.auditLog.create({
          data: {
            actorId,
            action: "Mengimpor kelas draft",
            target: `${definition.title} (${code})`,
            detail: `${prepared.chapters.length} bab, ${videoCount} video, ${slideCount} slide, ${quizCount} kuis (${questionCount} soal) — status DRAFT`,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: "Mengatur preview gratis Bab 1",
            target: `${definition.title} (${code})`,
            detail: `Menandai ${bab1MaterialCount} materi di Bab 1 sebagai isFreePreview = true (status kelas tetap DRAFT)`,
          },
        });

        return {
          skipped: false as const,
          code,
          chapters: prepared.chapters.length,
          videos: videoCount,
          slides: slideCount,
          quizzes: quizCount,
          questions: questionCount,
          bab1PreviewMaterials: bab1MaterialCount,
        };
      },
      { timeout: 120_000, maxWait: 15_000 },
    );

    if (imported.skipped) {
      for (const relativePath of prepared.createdFiles) {
        await deleteStorageFile(relativePath);
      }
      return { slug: definition.slug, status: "skipped" as const, reason: "Course.slug sudah ada di database" };
    }
    return {
      slug: definition.slug,
      status: "imported" as const,
      ...imported,
      warnings: prepared.warnings,
    };
  } catch (error) {
    for (const relativePath of prepared.createdFiles.reverse()) {
      try {
        await deleteStorageFile(relativePath);
      } catch {
        // Abaikan kegagalan pembersihan file saat rollback.
      }
    }
    throw error;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceStat = await fs.stat(options.sourceRoot).catch(() => null);
  if (!sourceStat?.isDirectory()) {
    throw new Error(
      `Folder sumber tidak ditemukan: ${options.sourceRoot}. Ekstrak arsip materi ke folder tersebut atau gunakan --source <folder>.`,
    );
  }

  await ensureStorageDirectories();
  const actor = await prisma.user.findFirst({
    where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (!actor) {
    throw new Error("Tidak ada akun SUPER_ADMIN/ADMIN aktif untuk pencatatan AuditLog");
  }

  const availableDefinitions = CLASS_DEFINITIONS.filter((definition) =>
    existsSync(path.join(options.sourceRoot, definition.folder)),
  );
  if (availableDefinitions.length === 0) {
    throw new Error(
      `Tidak ada folder kelas yang dikenali di ${options.sourceRoot}. Pastikan nama folder sesuai (mis. "css dasar", "python dasar").`,
    );
  }

  console.log(
    `${options.dryRun ? "[DRAFT DRY-RUN] " : ""}Mengimpor ${availableDefinitions.length} kelas dari ${options.sourceRoot} sebagai DRAFT...`,
  );

  const results = [];
  for (const definition of availableDefinitions) {
    console.log(`\n=== ${definition.title} (${definition.slug}) ===`);
    try {
      const result = await importClass(definition, options.sourceRoot, actor.id, options.dryRun);
      results.push(result);
      if (result.status === "imported") {
        console.log(
          `IMPORTED ${result.code}: ${result.chapters} bab, ${result.videos} video, ${result.slides} slide, ${result.quizzes} kuis (${result.questions} soal), preview Bab 1=${result.bab1PreviewMaterials}`,
        );
      } else if (result.status === "dry-run") {
        console.log(
          `DRY-RUN OK: ${result.chapters} bab, ${result.videos} video, ${result.slides} slide, ${result.quizzes} kuis (${result.questions} soal)`,
        );
      } else {
        console.log(`SKIPPED: ${result.reason}`);
      }
      const warnings = "warnings" in result ? (result.warnings ?? []) : [];
      for (const warning of warnings) {
        console.warn(`WARNING: ${warning}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ slug: definition.slug, status: "failed", error: message });
      console.error(`FAILED: ${message}`);
    }
  }

  const importedCount = results.filter((result) => result.status === "imported").length;
  const skippedCount = results.filter((result) => result.status === "skipped").length;
  const failedCount = results.filter((result) => result.status === "failed").length;
  console.log(
    `\nRingkasan: imported=${importedCount}, skipped=${skippedCount}, failed=${failedCount}${options.dryRun ? ", dry-run" : ""}`,
  );
  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
