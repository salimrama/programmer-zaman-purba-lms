import { NextResponse } from "next/server";
import { actionErrorResponse, parseJsonBody } from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { verifyTemplateBackground } from "@/app/admin/_lib/certificate-template";
import { certificatePreviewSchema } from "@/app/admin/_lib/validation";
import {
  CertificateRenderQueueError,
  withCertificateRenderSlot,
} from "@/app/api/learning/_lib/certificate-render-queue";
import { parseCertificateLayoutConfig } from "@/lib/certificate-template";
import { renderCertificatePngBuffer } from "@/lib/pdf/render-certificate-image";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import { formatDateId } from "@/lib/utils";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const rate = checkRateLimit({
    key: `admin-certificate-preview:${admin.id}:${getClientIp(request)}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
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
    const rendered = await withCertificateRenderSlot(() =>
      renderCertificatePngBuffer({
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
      }),
    );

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
    if (error instanceof CertificateRenderQueueError) {
      const response = NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
      response.headers.set("Retry-After", String(error.retryAfterSeconds));
      return response;
    }
    return actionErrorResponse(error, "Gagal membuat pratinjau PNG sertifikat.");
  }
}
