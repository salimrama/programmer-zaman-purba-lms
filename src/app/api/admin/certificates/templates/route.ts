import { NextResponse } from "next/server";
import { actionErrorResponse, parseJsonBody } from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { saveCertificateTemplateWithAssignments } from "@/app/admin/_lib/certificate-template-assignment";
import { verifyTemplateBackground } from "@/app/admin/_lib/certificate-template";
import { certificateTemplateSchema } from "@/app/admin/_lib/validation";
import { parseCertificateLayoutConfig } from "@/lib/certificate-template";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, certificateTemplateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    const background = await verifyTemplateBackground({
      bgImagePath: data.bgImagePath,
      bgWidth: data.bgWidth,
      bgHeight: data.bgHeight,
    });
    const layoutConfig = parseCertificateLayoutConfig(data.layoutConfig);
    const template = await saveCertificateTemplateWithAssignments({
      adminId: admin.id,
      templateId: null,
      background,
      layoutConfig,
      data: {
        name: data.name,
        isDefault: data.isDefault,
        courseIds: data.courseIds,
        certPrefix: data.certPrefix,
      },
    });

    return NextResponse.json({
      message: `Template "${template.name}" berhasil disimpan.`,
      id: template.id,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menyimpan template sertifikat.");
  }
}
