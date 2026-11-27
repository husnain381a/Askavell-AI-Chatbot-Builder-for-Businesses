import { db } from "@/lib/server/db";
import { json } from "@/lib/server/http";
import { checkRuntime, serviceConfigured } from "@/lib/server/env";

export async function GET() {
  if (!serviceConfigured()) return json({ status: "setup_required" }, 503);
  try {
    checkRuntime();
    const { error } = await db()
      .from("businesses")
      .select("id", { head: true, count: "estimated" })
      .limit(1)
      .abortSignal(AbortSignal.timeout(3000));
    if (error) throw error;
    return json({ status: "ok" });
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
