import assert from "node:assert/strict";
import {
  evaluateCertificateTemplateAssignmentPlan,
  evaluateCertificateTemplateDeletion,
  type CertificateTemplateAssignmentCourse,
} from "../src/lib/certificate-template";

function course(
  overrides: Partial<CertificateTemplateAssignmentCourse> &
    Pick<CertificateTemplateAssignmentCourse, "id" | "title">,
): CertificateTemplateAssignmentCourse {
  return {
    code: `KLS-${overrides.id}`,
    status: "DRAFT",
    certificateTemplateId: null,
    certificateTemplate: null,
    certPrefix: "PZP-TEST",
    ...overrides,
  };
}

const templateA = { id: "template-a", name: "Sertifikat A" };
const templateB = { id: "template-b", name: "Sertifikat B" };

// 1. Satu template dapat menampung lebih dari satu kelas sekaligus.
{
  const courses = [
    course({ id: "c1", title: "Kelas Satu" }),
    course({ id: "c2", title: "Kelas Dua" }),
  ];
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: null,
    nextTemplateName: "Sertifikat B",
    desiredCourseIds: ["c1", "c2"],
    courses,
  });
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.changes.length, 2);
    assert.deepEqual(
      plan.changes.map((change) => change.kind),
      ["add", "add"],
    );
  }
}

// 2. Kelas DRAFT milik Sertifikat A dapat dipindahkan ke Sertifikat B.
{
  const draftFromA = course({
    id: "c-draft",
    title: "Kelas Draft A",
    status: "DRAFT",
    certificateTemplateId: templateA.id,
    certificateTemplate: templateA,
  });
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: templateB.id,
    existingTemplateName: templateB.name,
    nextTemplateName: templateB.name,
    desiredCourseIds: ["c-draft"],
    courses: [draftFromA],
  });
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.changes.length, 1);
    const change = plan.changes[0];
    assert.equal(change?.kind, "move");
    if (change?.kind === "move") {
      assert.equal(change.sourceTemplateName, templateA.name);
      assert.equal(change.destinationTemplateName, templateB.name);
    }
  }
}

// 3. Kelas PUBLISHED milik Sertifikat A ditolak 409 saat dicoba pindah ke B.
{
  const publishedFromA = course({
    id: "c-pub",
    title: "Kelas Terbit A",
    status: "PUBLISHED",
    certificateTemplateId: templateA.id,
    certificateTemplate: templateA,
  });
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: templateB.id,
    existingTemplateName: templateB.name,
    nextTemplateName: templateB.name,
    desiredCourseIds: ["c-pub"],
    courses: [publishedFromA],
  });
  assert.equal(plan.ok, false);
  if (!plan.ok) {
    assert.equal(plan.status, 409);
    assert.match(plan.message, /Kelas Terbit A/);
    assert.match(plan.message, /Sertifikat A/);
  }
}

// 4. Kelas PUBLISHED yang terpasang di Sertifikat A ditolak 409 jika dilepas.
{
  const publishedFromA = course({
    id: "c-pub",
    title: "Kelas Terbit A",
    status: "PUBLISHED",
    certificateTemplateId: templateA.id,
    certificateTemplate: templateA,
  });
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: templateA.id,
    existingTemplateName: templateA.name,
    nextTemplateName: templateA.name,
    desiredCourseIds: [],
    courses: [publishedFromA],
  });
  assert.equal(plan.ok, false);
  if (!plan.ok) {
    assert.equal(plan.status, 409);
    assert.match(plan.message, /Kelas Terbit A/);
    assert.match(plan.message, /wajib memiliki sertifikat/);
  }
}

// 5. Kelas PUBLISHED yang tetap terpasang di template saat ini diperbolehkan.
{
  const publishedFromA = course({
    id: "c-pub",
    title: "Kelas Terbit A",
    status: "PUBLISHED",
    certificateTemplateId: templateA.id,
    certificateTemplate: templateA,
  });
  const draftFromA = course({
    id: "c-draft",
    title: "Kelas Draft A",
    status: "DRAFT",
    certificateTemplateId: templateA.id,
    certificateTemplate: templateA,
  });
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: templateA.id,
    existingTemplateName: templateA.name,
    nextTemplateName: templateA.name,
    desiredCourseIds: ["c-pub"],
    courses: [publishedFromA, draftFromA],
  });
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.changes.length, 1);
    assert.equal(plan.changes[0]?.kind, "remove");
    if (plan.changes[0]?.kind === "remove") {
      assert.equal(plan.changes[0].course.id, "c-draft");
      assert.equal(plan.changes[0].sourceTemplateName, templateA.name);
    }
  }
}

// 6. Kelas PUBLISHED tanpa template (legacy null) boleh ditambahkan ke template.
{
  const legacyPublished = course({
    id: "c-legacy",
    title: "Kelas Legacy",
    status: "PUBLISHED",
    certificateTemplateId: null,
    certificateTemplate: null,
  });
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: templateB.id,
    existingTemplateName: templateB.name,
    nextTemplateName: templateB.name,
    desiredCourseIds: ["c-legacy"],
    courses: [legacyPublished],
  });
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.changes[0]?.kind, "add");
  }
}

// 7. Kelas tak dikenal ditolak 404.
{
  const plan = evaluateCertificateTemplateAssignmentPlan({
    templateId: null,
    nextTemplateName: "Sertifikat B",
    desiredCourseIds: ["missing"],
    courses: [],
  });
  assert.equal(plan.ok, false);
  if (!plan.ok) {
    assert.equal(plan.status, 404);
  }
}

// 8. Hapus template ditolak jika dipakai kelas PUBLISHED.
{
  const result = evaluateCertificateTemplateDeletion({
    templateName: "Sertifikat A",
    linkedCourses: [
      {
        id: "c-pub",
        code: "KLS-PUB",
        title: "Kelas Terbit",
        status: "PUBLISHED",
      },
    ],
    certificateCount: 0,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 409);
    assert.match(result.message, /Kelas Terbit/);
  }
}

// 9. Hapus template ditolak jika sudah ada sertifikat siswa terbit.
{
  const result = evaluateCertificateTemplateDeletion({
    templateName: "Sertifikat A",
    linkedCourses: [
      {
        id: "c-draft",
        code: "KLS-DRAFT",
        title: "Kelas Draft",
        status: "DRAFT",
      },
    ],
    certificateCount: 2,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 409);
    assert.match(result.message, /2 sertifikat siswa/);
  }
}

// 10. Hapus template hanya dipakai kelas DRAFT mengembalikan daftar kelas dilepas.
{
  const result = evaluateCertificateTemplateDeletion({
    templateName: "Sertifikat A",
    linkedCourses: [
      {
        id: "c-draft",
        code: "KLS-DRAFT",
        title: "Kelas Draft",
        status: "DRAFT",
      },
    ],
    certificateCount: 0,
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.draftCourses.length, 1);
    assert.equal(result.draftCourses[0]?.title, "Kelas Draft");
  }
}

console.log("certificate-template-assignment: semua pengujian lulus");
