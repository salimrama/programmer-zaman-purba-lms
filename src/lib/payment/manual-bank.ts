import { formatRupiah } from "@/lib/utils";
import type {
  PaymentGateway,
  PaymentInstruction,
  PaymentInstructionInput,
  PaymentProofVerificationInput,
  PaymentVerificationResult,
  RefundInstructionInput,
  RefundInstructionResult,
} from "./adapter";

function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

export class ManualBankTransferProvider implements PaymentGateway {
  readonly id = "manual_bank_transfer" as const;
  readonly label = "Transfer bank manual";

  createPaymentInstruction(input: PaymentInstructionInput): PaymentInstruction {
    return {
      gatewayId: this.id,
      method: `Transfer bank ${input.bankAccount.bankName}`,
      methodLabel: "Transfer bank manual",
      bankName: input.bankAccount.bankName,
      accountNumber: input.bankAccount.accountNumber,
      accountHolder: input.bankAccount.accountHolder,
      amount: input.amount,
      expiresAt: input.expiresAt,
      instructions: [
        `Transfer tepat ${formatRupiah(input.amount)} ke rekening ${input.bankAccount.bankName} ${input.bankAccount.accountNumber} atas nama ${input.bankAccount.accountHolder}.`,
        `Tulis nomor pesanan ${input.invoiceNumber} pada berita transfer.`,
        "Unggah foto bukti transfer berformat JPG atau PNG maksimal 2 MB sebelum batas waktu pembayaran.",
      ],
    };
  }

  verifyPaymentProof(
    input: PaymentProofVerificationInput,
  ): PaymentVerificationResult {
    if (!input.proofFileName.trim() || input.proofSizeBytes <= 0) {
      throw new Error("Bukti transfer tidak valid.");
    }

    return {
      status: "PENDING_VERIFICATION",
      requiresManualReview: true,
      note: `Bukti transfer ${input.proofFileName} (${formatFileSize(input.proofSizeBytes)}) diterima untuk pesanan ${input.invoiceNumber} dan menunggu verifikasi admin.`,
    };
  }

  createRefundInstruction(
    input: RefundInstructionInput,
  ): RefundInstructionResult {
    return {
      status: "PENDING_REVIEW",
      note: `Pengajuan refund ${input.invoiceNumber} dengan progres ${input.progressPercent}% dan rekomendasi pengembalian ${input.recommendedPercent}% menunggu review admin.`,
    };
  }
}
