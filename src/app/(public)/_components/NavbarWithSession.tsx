import { connection } from "next/server";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { getNavbarUser } from "../_lib/session";

export async function NavbarWithSession() {
  await connection();
  const user = await getNavbarUser();
  return <PublicNavbar user={user} />;
}
