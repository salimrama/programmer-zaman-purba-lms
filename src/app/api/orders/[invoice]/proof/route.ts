import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/payment/http";
import { notifyActiveAdmins } from "@/lib/payment/notifications";
import { appendTimelineLog } from "@/lib/payment/order-utils";
import { getPaymentGateway } from "@/lib/payment";
import { getRequestStudent } from "@/lib/payment/student";
import {
  deleteStorageFile,
  saveUploadedFile,
  validateFileUpload,
} from "@/lib/storage";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import {
  readFormDataBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";

const ALLOWED_UPLOAD_STATUSES = new Set(["PENDING_PAYMENT"]);

class ProofUploadError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ProofUploadError";
    this.status = status;
  }
}

function statusErrorMessage(status: string) {
  switch (status) {
    case "PENDING_VERIFICATION":
      return "Bukti pembayaran untuk pesanan ini sudah dikirim dan sedang diverifikasi admin.";
    case "APPROVED":
      return "Pesanan ini sudah terverifikasi dan tidak memerlukan bukti pembayaran lagi.";
    case "CANCELLED":
      return "Pesanan ini sudah dibatalkan dan tidak dapat menerima bukti pembayaran.";
    case "EXPIRED":
      return "Pesanan ini sudah kedaluwarsa dan tidak dapat menerima bukti pembayaran.";
    case "REJECTED":
      return "Pesanan ini sudah ditolak dan tidak dapat menerima unggahan bukti pembayaran lagi. Silakan buat pesanan baru.";
    default:
      return "Status pesanan ini tidak dapat menerima unggahan bukti pembayaran.";
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ invoice: string }> },
) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const rate = checkRateLimit({
    key: `proof:${getClientIp(request)}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const { invoice } = await context.params;
  const student = await getRequestStudent(request);

  if (!student) {
    return jsonError("Silakan masuk terlebih dahulu untuk mengunggah bukti.", 401);
  }
  if (student.status !== "ACTIVE") {
    return jsonError("Akun kamu tidak aktif. Hubungi admin untuk bantuan.", 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 3 * 1024 * 1024) {
    return jsonError("Ukuran unggahan terlalu besar. Maksimal 2 MB.", 413);
  }

  const initialOrder = await prisma.order.findUnique({
    where: { invoiceNumber: invoice },
    select: {
      id: true,
      invoiceNumber: true,
      userId: true,
      status: true,
      totalAmount: true,
    },
  });

  if (!initialOrder) {
    return jsonError("Pesanan tidak ditemukan.", 404);
  }
  if (initialOrder.userId !== student.id) {
    return jsonError("Kamu tidak memiliki akses ke pesanan ini.", 403);
  }

  if (!ALLOWED_UPLOAD_STATUSES.has(initialOrder.status)) {
    return jsonError(statusErrorMessage(initialOrder.status), 400);
  }

  const now = new Date();

  const formDataResult = await readFormDataBodyLimited(request, 3 * 1024 * 1024);
  if (!formDataResult.ok) {
    return formDataResult.response;
  }
  const formData = formDataResult.formData;

  const fileEntry = formData.get("proof");
  if (!(fileEntry instanceof File)) {
    return jsonError("Pilih foto bukti transfer terlebih dahulu.", 400);
  }
  if (fileEntry.size <= 0) {
    return jsonError("Berkas bukti transfer kosong. Pilih foto lain.", 400);
  }

  const validation = validateFileUpload("proofs", fileEntry.name, fileEntry.size);
  if (!validation.valid) {
    return jsonError(validation.error, 400);
  }

  if (
    fileEntry.type &&
    !["image/jpeg", "image/jpg", "image/png"].includes(fileEntry.type)
  ) {
    return jsonError(
      "Format file tidak didukung. Gunakan jpg, jpeg, atau png.",
      400,
    );
  }

  let transferredAt = now;
  const transferredAtRaw = formData.get("transferredAt");
  if (typeof transferredAtRaw === "string" && transferredAtRaw.trim()) {
    const parsedDate = new Date(transferredAtRaw);
    if (Number.isNaN(parsedDate.getTime())) {
      return jsonError("Tanggal transfer tidak valid.", 400);
    }
    if (parsedDate.getTime() > now.getTime() + 5 * 60 * 1000) {
      return jsonError("Tanggal transfer tidak boleh melewati waktu saat ini.", 400);
    }
    transferredAt = parsedDate;
  }

  const originalName = fileEntry.name || "bukti-transfer.jpg";
  const fileBuffer = Buffer.from(await fileEntry.arrayBuffer());
  const contentValidation = validateFileUpload(
    "proofs",
    originalName,
    fileBuffer.byteLength,
    fileBuffer,
  );
  if (!contentValidation.valid) {
    return jsonError(contentValidation.error, 400);
  }

  let savedProofPath: string;
  try {
    savedProofPath = await saveUploadedFile("proofs", originalName, fileBuffer);
  } catch (error) {
    console.error("Gagal menyimpan bukti transfer:", error);
    return jsonError(
      "Gagal menyimpan bukti transfer. Periksa kembali berkas lalu coba lagi.",
      400,
    );
  }

  const gateway = getPaymentGateway();
  const verification = gateway.verifyPaymentProof({
    invoiceNumber: initialOrder.invoiceNumber,
    amount: initialOrder.totalAmount,
    proofFileName: originalName,
    proofSizeBytes: fileEntry.size,
    transferredAt,
  });

  let transactionResult:
    | { kind: "expired" }
    | {
        kind: "updated";
        updatedOrder: {
          invoiceNumber: string;
          status: string;
          paymentProofPath: string | null;
          paymentProofName: string | null;
          paymentProofSize: number | null;
          transferredAt: Date | null;
        };
        previousProofPath: string | null;
      };

  try {
    transactionResult = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "order" WHERE id = ${initialOrder.id} FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new ProofUploadError("Pesanan tidak ditemukan.", 404);
      }

      const current = await tx.order.findUnique({
        where: { id: initialOrder.id },
        select: {
          id: true,
          invoiceNumber: true,
          userId: true,
          status: true,
          expiresAt: true,
          paymentProofPath: true,
          timelineLogs: true,
        },
      });

      if (!current) {
        throw new ProofUploadError("Pesanan tidak ditemukan.", 404);
      }
      if (current.userId !== student.id) {
        throw new ProofUploadError(
          "Kamu tidak memiliki akses ke pesanan ini.",
          403,
        );
      }

      const freshNow = new Date();
      if (
        current.status === "PENDING_PAYMENT" &&
        current.expiresAt.getTime() < freshNow.getTime()
      ) {
        await tx.order.update({
          where: { id: current.id },
          data: {
            status: "EXPIRED",
            timelineLogs: appendTimelineLog(current.timelineLogs, {
              event: "Pesanan kedaluwarsa",
              timestamp: freshNow.toISOString(),
              note: "Batas waktu pembayaran 24 jam sudah lewat.",
            }),
          },
        });
        return { kind: "expired" as const };
      }
      if (!ALLOWED_UPLOAD_STATUSES.has(current.status)) {
        throw new ProofUploadError(statusErrorMessage(current.status), 400);
      }

      const updated = await tx.order.update({
        where: { id: current.id },
        data: {
          status: verification.status,
          paymentProofPath: savedProofPath,
          paymentProofName: originalName,
          paymentProofSize: fileEntry.size,
          transferredAt,
          rejectionReason: null,
          timelineLogs: appendTimelineLog(current.timelineLogs, {
            event: "Bukti transfer diunggah",
            timestamp: freshNow.toISOString(),
            note: verification.note,
          }),
        },
        select: {
          invoiceNumber: true,
          status: true,
          paymentProofPath: true,
          paymentProofName: true,
          paymentProofSize: true,
          transferredAt: true,
        },
      });

      await tx.notification.create({
        data: {
          userId: student.id,
          title: "Bukti pembayaran terkirim",
          message: `Bukti transfer untuk pesanan ${current.invoiceNumber} sudah kami terima dan sedang diverifikasi admin.`,
          link: `/pesanan/${current.invoiceNumber}`,
        },
      });

      await notifyActiveAdmins(
        {
          title: "Pembayaran menunggu verifikasi",
          message: `Bukti transfer pesanan ${current.invoiceNumber} dari ${student.name} menunggu verifikasi.`,
          link: `/admin/pesanan/${current.invoiceNumber}`,
        },
        tx,
      );

      return {
        kind: "updated" as const,
        updatedOrder: updated,
        previousProofPath: current.paymentProofPath,
      };
    });
  } catch (error) {
    await deleteStorageFile(savedProofPath).catch((cleanupError) => {
      console.error("Gagal menghapus berkas bukti sementara:", cleanupError);
    });
    if (error instanceof ProofUploadError) {
      return jsonError(error.message, error.status);
    }
    console.error("Gagal menyimpan bukti pembayaran:", error);
    return jsonError(
      "Gagal menyimpan bukti pembayaran. Silakan coba lagi.",
      500,
    );
  }

  if (transactionResult.kind === "expired") {
    await deleteStorageFile(savedProofPath).catch((cleanupError) => {
      console.error("Gagal menghapus berkas bukti sementara:", cleanupError);
    });
    return jsonError(
      "Pesanan sudah kedaluwarsa karena melewati batas pembayaran 24 jam.",
      400,
    );
  }

  const { updatedOrder, previousProofPath } = transactionResult;
  if (previousProofPath && previousProofPath !== savedProofPath) {
    await deleteStorageFile(previousProofPath).catch((cleanupError) => {
      console.error("Gagal menghapus bukti pembayaran lama:", cleanupError);
    });
  }

  return NextResponse.json({
    success: true,
    status: updatedOrder.status,
    invoiceNumber: updatedOrder.invoiceNumber,
    proof: {
      path: updatedOrder.paymentProofPath,
      name: updatedOrder.paymentProofName,
      size: updatedOrder.paymentProofSize,
      transferredAt: updatedOrder.transferredAt?.toISOString() ?? null,
    },
  });
}
