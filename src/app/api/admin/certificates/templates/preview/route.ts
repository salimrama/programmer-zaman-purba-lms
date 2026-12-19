import { actionErrorResponse, parseJsonBody } from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { verifyTemplateBackground } from "@/app/admin/_lib/certificate-template";
import { certificatePreviewSchema } from "@/app/admin/_lib/validation";
import { parseCertificateLayoutConfig } from "@/lib/certificate-template";
import { renderCertificatePngBuffer } from "@/lib/pdf/render-certificate-image";
import { formatDateId } from "@/lib/utils";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }

  const parsed = await parseJsonBody(request, certificatePreviewSchema);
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
    const rendered = await renderCertificatePngBuffer({
      data: {
        studentName: "Nama Siswa",
        courseName: "Nama Kelas",
        issueDate: formatDateId(new Date()),
        certificateCode: "PZP-KLS-0001",
      },
      template: {
        bgImagePath: background.path,
        bgWidth: background.width,
        bgHeight: background.height,
        layoutConfig,
      },
      fieldTexts: data.fieldTexts,
    });

    return new Response(new Uint8Array(rendered.pngBytes), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": 'attachment; filename="pratinjau-sertifikat.png"',
        "Cache-Control": "private, no-store, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal membuat pratinjau PNG sertifikat.");
  }
}
