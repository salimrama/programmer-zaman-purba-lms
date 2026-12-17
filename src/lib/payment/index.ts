import type { PaymentGateway } from "./adapter";
import { ManualBankTransferProvider } from "./manual-bank";

let activeGateway: PaymentGateway | null = null;

export function getPaymentGateway(): PaymentGateway {
  if (!activeGateway) {
    activeGateway = new ManualBankTransferProvider();
  }
  return activeGateway;
}

export { ManualBankTransferProvider } from "./manual-bank";
export type {
  PaymentBankAccountInfo,
  PaymentGateway,
  PaymentGatewayId,
  PaymentInstruction,
  PaymentInstructionInput,
  PaymentProductInfo,
  PaymentProofVerificationInput,
  PaymentVerificationResult,
  RefundInstructionInput,
  RefundInstructionResult,
} from "./adapter";
