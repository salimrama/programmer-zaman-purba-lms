export type PaymentGatewayId = "manual_bank_transfer";

export interface PaymentProductInfo {
  type: "course" | "package";
  id: string;
  name: string;
}

export interface PaymentBankAccountInfo {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface PaymentInstructionInput {
  invoiceNumber: string;
  amount: number;
  expiresAt: Date;
  product: PaymentProductInfo;
  bankAccount: PaymentBankAccountInfo;
}

export interface PaymentInstruction {
  gatewayId: PaymentGatewayId;
  method: string;
  methodLabel: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  expiresAt: Date;
  instructions: string[];
}

export interface PaymentProofVerificationInput {
  invoiceNumber: string;
  amount: number;
  proofFileName: string;
  proofSizeBytes: number;
  transferredAt: Date;
}

export interface PaymentVerificationResult {
  status: "PENDING_VERIFICATION" | "APPROVED";
  requiresManualReview: boolean;
  note: string;
}

export interface RefundInstructionInput {
  invoiceNumber: string;
  amount: number;
  reason: string;
  studentBankInfo: string;
  progressPercent: number;
  recommendedPercent: number;
}

export interface RefundInstructionResult {
  status: "PENDING_REVIEW" | "PROCESSING";
  note: string;
}

export interface PaymentGateway {
  readonly id: PaymentGatewayId;
  readonly label: string;
  createPaymentInstruction(input: PaymentInstructionInput): PaymentInstruction;
  verifyPaymentProof(
    input: PaymentProofVerificationInput,
  ): PaymentVerificationResult;
  createRefundInstruction(
    input: RefundInstructionInput,
  ): RefundInstructionResult;
}
