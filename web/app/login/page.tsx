import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authorized, cookieName, settings } from "@/lib/auth";
import Login from "@/components/login";
export default async function Page() {
  if (authorized((await cookies()).get(cookieName)?.value)) redirect("/");
  return <Login configured={!!settings()} />;
}
