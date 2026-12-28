export const PASSWORD_REQUIREMENT =
  "Minimal 8 karakter, campur huruf dan angka.";

export const DUPLICATE_EMAIL_MESSAGE =
  "Alamat email sudah digunakan. Silakan masuk atau gunakan email lain.";

export const OTP_LENGTH = 6;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)[\s\S]{8,128}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BACKUP_CODE_PATTERN = /^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/;

export function isValidPassword(value: string) {
  return PASSWORD_PATTERN.test(value);
}

export function isValidEmail(value: string) {
  return EMAIL_PATTERN.test(value.trim());
}

export function isValidBackupCode(value: string) {
  return BACKUP_CODE_PATTERN.test(value.trim());
}

export function isValidOtpCode(value: string) {
  return /^\d{6}$/.test(value.trim());
}

export function sanitizeBackupCodeInput(value: string) {
  return value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 11);
}

export function getSafeNextPath(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  if (trimmed.includes("\\")) {
    return null;
  }
  return trimmed;
}

export interface PostVerificationUserShape {
  role?: string;
  onboardingData?: unknown;
}

export function resolvePostVerificationDestination(
  user: PostVerificationUserShape | null | undefined,
) {
  if (user?.role === "ADMIN" || user?.role === "SUPER_ADMIN") {
    return "/admin";
  }
  if (user?.onboardingData && typeof user.onboardingData === "object") {
    return "/kelas-saya";
  }
  return "/onboarding";
}

export function resolveStudentDestination(
  nextPath: string | null,
  role: string | undefined,
) {
  const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";
  if (isAdmin) {
    if (nextPath && nextPath.startsWith("/admin") && nextPath !== "/admin/masuk") {
      return nextPath;
    }
    return "/admin";
  }
  if (nextPath && (nextPath === "/admin" || nextPath.startsWith("/admin/"))) {
    return "/";
  }
  return nextPath ?? "/";
}

export function resolveAdminDestination(nextPath: string | null) {
  if (
    nextPath &&
    nextPath.startsWith("/admin") &&
    !nextPath.startsWith("/admin/masuk")
  ) {
    return nextPath;
  }
  return "/admin";
}

export interface AuthApiError {
  code?: string;
  message?: string;
}

export async function readJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function signOutSilently() {
  try {
    await fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    return;
  }
}

export function getAuthErrorCode(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const code = record.code ?? record.error;
  return typeof code === "string" ? code : null;
}

export function getAuthErrorMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  return typeof record.message === "string" ? record.message : null;
}
