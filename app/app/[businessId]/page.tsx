import { redirect } from "next/navigation";
export default async function Business({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  redirect("/app/" + (await params).businessId + "/overview");
}
