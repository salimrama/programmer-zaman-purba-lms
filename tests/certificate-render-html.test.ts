import assert from "node:assert/strict";
import {
  DEFAULT_CERTIFICATE_LAYOUT,
  cloneCertificateLayout,
  type CertificateLayoutConfig,
} from "../src/lib/certificate-template";
import {
  buildCustomCertificateHtml,
  formatCertificateFontFamily,
} from "../src/lib/pdf/certificate-custom-html";

const SAMPLE_BACKGROUND = {
  dataUrl: "data:image/png;base64,AAAA",
  width: 2246,
  height: 1588,
};

const SAMPLE_DATA = {
  studentName: "salimramadhan",
  courseName: "test sertifikat",
  issueDate: "28 Desember 2026",
  certificateCode: "PZP-KLS-0001",
};

function extractFieldRule(html: string, key: string): string {
  const match = new RegExp(
    `\\.cert-field-${key}\\s*\\{([^}]*)\\}`,
    "m",
  ).exec(html);
  assert.ok(match, `Aturan CSS .cert-field-${key} harus ada`);
  return match[1] ?? "";
}

function assertRuleIncludes(rule: string, declarations: readonly string[]) {
  for (const declaration of declarations) {
    assert.ok(
      rule.includes(declaration),
      `Aturan field harus memuat "${declaration}", isi: ${rule}`,
    );
  }
}

function testFieldCssAndFontFamilies() {
  const layout: CertificateLayoutConfig = {
    version: 1,
    fields: {
      name: {
        ...DEFAULT_CERTIFICATE_LAYOUT.fields.name,
        xPercent: 12.5,
        yPercent: 30,
        maxWidthPercent: 75,
        fontSizePx: 96,
        fontFamily: "Playfair Display",
        fontWeight: 700,
        color: "#182218",
        align: "center",
      },
      course: {
        ...DEFAULT_CERTIFICATE_LAYOUT.fields.course,
        xPercent: 10,
        yPercent: 52,
        maxWidthPercent: 80,
        fontSizePx: 48,
        fontFamily: "Plus Jakarta Sans",
        fontWeight: 700,
        color: "#1A2B1C",
        align: "center",
      },
      date: {
        ...DEFAULT_CERTIFICATE_LAYOUT.fields.date,
        xPercent: 8,
        yPercent: 84,
        maxWidthPercent: 40,
        fontSizePx: 24,
        fontFamily: "Great Vibes",
        fontWeight: 400,
        color: "#334433",
        align: "left",
      },
      code: {
        ...DEFAULT_CERTIFICATE_LAYOUT.fields.code,
        xPercent: 55,
        yPercent: 86,
        maxWidthPercent: 35,
        fontSizePx: 22,
        fontFamily: "JetBrains Mono",
        fontWeight: 400,
        color: "#445544",
        align: "right",
      },
    },
  };

  const html = buildCustomCertificateHtml({
    data: SAMPLE_DATA,
    template: {
      bgWidth: 2246,
      layoutConfig: layout,
    },
    background: SAMPLE_BACKGROUND,
    fieldTexts: {
      name: "salimramadhan",
      course: "test sertifikat",
    },
  });

  assert.doesNotMatch(
    html,
    /<div[^>]*class="cert-field[^"]*"[^>]*style=/,
    "Field tidak boleh memakai atribut style inline yang rawan terpotong kutip",
  );

  const nameRule = extractFieldRule(html, "name");
  assertRuleIncludes(nameRule, [
    "position: absolute;",
    "box-sizing: border-box;",
    "left: 12.5%;",
    "top: 30%;",
    "width: 75%;",
    "font-family: 'Playfair Display', Georgia, serif;",
    "font-size: 96px;",
    "font-weight: 700;",
    "color: #182218;",
    "text-align: center;",
    "line-height: 1.15;",
    "white-space: pre-wrap;",
    "overflow-wrap: anywhere;",
    "word-break: break-word;",
  ]);
  assert.ok(!nameRule.includes('"'), "Aturan field tidak boleh mengandung kutip ganda");

  const courseRule = extractFieldRule(html, "course");
  assertRuleIncludes(courseRule, [
    "left: 10%;",
    "top: 52%;",
    "width: 80%;",
    "font-family: 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif;",
    "font-size: 48px;",
    "font-weight: 700;",
    "color: #1A2B1C;",
    "text-align: center;",
  ]);

  const dateRule = extractFieldRule(html, "date");
  assertRuleIncludes(dateRule, [
    "left: 8%;",
    "top: 84%;",
    "width: 40%;",
    "font-family: 'Great Vibes', 'Brush Script MT', cursive;",
    "font-size: 24px;",
    "font-weight: 400;",
    "color: #334433;",
    "text-align: left;",
  ]);

  const codeRule = extractFieldRule(html, "code");
  assertRuleIncludes(codeRule, [
    "left: 55%;",
    "top: 86%;",
    "width: 35%;",
    "font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;",
    "font-size: 22px;",
    "font-weight: 400;",
    "color: #445544;",
    "text-align: right;",
  ]);

  for (const key of ["name", "course", "date", "code"]) {
    const rule = extractFieldRule(html, key);
    for (const property of [
      "position",
      "box-sizing",
      "left",
      "top",
      "width",
      "font-family",
      "font-size",
      "font-weight",
      "color",
      "text-align",
    ]) {
      assert.match(
        rule,
        new RegExp(`(^|\\s)${property}:\\s`),
        `.cert-field-${key} harus memuat properti ${property}`,
      );
    }
    assert.match(rule, /font-size:\s[\d.]+px;/, "font-size wajib memakai satuan px");
  }

  assert.ok(html.includes(">salimramadhan<"));
  assert.ok(html.includes(">test sertifikat<"));
  assert.ok(html.includes(">28 Desember 2026<"));
  assert.ok(html.includes(">PZP-KLS-0001<"));

  assert.equal(
    formatCertificateFontFamily("Playfair Display"),
    "'Playfair Display', Georgia, serif",
  );
  assert.equal(
    formatCertificateFontFamily("Plus Jakarta Sans"),
    "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  );
  assert.equal(
    formatCertificateFontFamily("Great Vibes"),
    "'Great Vibes', 'Brush Script MT', cursive",
  );
  assert.equal(
    formatCertificateFontFamily("JetBrains Mono"),
    "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  );
  for (const family of [
    "Playfair Display",
    "Plus Jakarta Sans",
    "Great Vibes",
    "JetBrains Mono",
  ]) {
    assert.ok(!formatCertificateFontFamily(family).includes('"'));
  }
}

function testCanvasScalingAndEscaping() {
  const layout = cloneCertificateLayout(DEFAULT_CERTIFICATE_LAYOUT);
  layout.fields.name.fontSizePx = 56;

  const large = buildCustomCertificateHtml({
    data: {
      ...SAMPLE_DATA,
      studentName: 'A < B & "C"',
    },
    template: {
      bgWidth: 2246,
      layoutConfig: layout,
    },
    background: {
      dataUrl: "data:image/png;base64,AAAA",
      width: 2246,
      height: 1588,
    },
  });
  assert.ok(extractFieldRule(large, "name").includes("font-size: 56px;"));
  assert.ok(
    extractFieldRule(large, "course").includes("font-size: 30px;"),
  );
  assert.ok(large.includes("A &lt; B &amp; &quot;C&quot;"));
  assert.ok(large.includes("width: 2246px;"));
  assert.ok(large.includes("height: 1588px;"));

  const mediumLayout = cloneCertificateLayout(DEFAULT_CERTIFICATE_LAYOUT);
  mediumLayout.fields.name.fontSizePx = 48;
  const medium = buildCustomCertificateHtml({
    data: SAMPLE_DATA,
    template: {
      bgWidth: 1200,
      layoutConfig: mediumLayout,
    },
    background: {
      dataUrl: "data:image/png;base64,AAAA",
      width: 1200,
      height: 800,
    },
  });
  assert.ok(extractFieldRule(medium, "name").includes("font-size: 48px;"));
  assert.ok(extractFieldRule(medium, "name").includes("left: 15%;"));
  assert.ok(extractFieldRule(medium, "name").includes("width: 70%;"));

  const scaledLayout = cloneCertificateLayout(DEFAULT_CERTIFICATE_LAYOUT);
  scaledLayout.fields.name.fontSizePx = 56;
  const scaled = buildCustomCertificateHtml({
    data: SAMPLE_DATA,
    template: {
      bgWidth: 1123,
      layoutConfig: scaledLayout,
    },
    background: {
      dataUrl: "data:image/png;base64,AAAA",
      width: 2246,
      height: 1588,
    },
  });
  assert.ok(
    extractFieldRule(scaled, "name").includes("font-size: 112px;"),
    "Skala font harus mengikuti backgroundWidth / template.bgWidth",
  );

  const hiddenLayout = cloneCertificateLayout(DEFAULT_CERTIFICATE_LAYOUT);
  hiddenLayout.fields.code.visible = false;
  const hidden = buildCustomCertificateHtml({
    data: SAMPLE_DATA,
    template: {
      bgWidth: 2246,
      layoutConfig: hiddenLayout,
    },
    background: SAMPLE_BACKGROUND,
  });
  assert.ok(!hidden.includes('class="cert-field cert-field-code"'));
  assert.match(extractFieldRule(hidden, "code"), /width: 30%;/);
}

function main() {
  testFieldCssAndFontFamilies();
  testCanvasScalingAndEscaping();
  console.log("certificate-render-html: semua pengujian lulus");
}

main();
