import { getSessionUser } from "@/components/student/server-session";
import { ApiError } from "./errors";

export async function requireApiSession() {
  const user = await getSessionUser();
  if (!user) {
    throw new ApiError("Silakan masuk terlebih dahulu", 401);
  }
  if (user.status !== "ACTIVE") {
    throw new ApiError("Akun kamu tidak aktif", 403);
  }
  return user;
}
