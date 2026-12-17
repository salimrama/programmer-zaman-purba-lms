export interface PaymentViewData {
  invoiceNumber: string;
  status: string;
  createdAt: string;
  expiresAt: string;
  subtotal: number;
  productDiscount: number;
  couponDiscount: number;
  totalAmount: number;
  couponCode: string | null;
  productTitle: string;
  productMeta: string;
  productType: "course" | "package";
  productSlug: string | null;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  method: string;
  instructions: string[];
  transferredAt: string | null;
  rejectionReason: string | null;
  paymentProofPath: string | null;
  paymentProofName: string | null;
  paymentProofSize: number | null;
}
