import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { authorized, cookieName } from "@/lib/auth";
import { dashboard } from "@/lib/store";
import Workspace from "@/components/workspace";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: PageProps<"/[[...section]]">) {
  if (!authorized((await cookies()).get(cookieName)?.value)) redirect("/login");
  const section = (await params).section?.join("/") ?? "";
  if (!["", "keywords", "bewertungen", "quellen"].includes(section)) notFound();
  const query = (await searchParams).id;
  const id = query === undefined ? undefined : Number(query);
  if (id !== undefined && (!Number.isSafeInteger(id) || id < 1)) notFound();
  let data;
  try {
    data = dashboard(id);
  } catch (e) {
    if (e instanceof Error && "status" in e && e.status === 404) notFound();
    throw e;
  }
  return (
    <Workspace
      key={section + ":" + data.app?.id}
      section={section}
      data={data}
    />
  );
}
