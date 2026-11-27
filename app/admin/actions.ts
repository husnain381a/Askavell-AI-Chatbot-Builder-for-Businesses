"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { rpc } from "@/lib/server/db";
import { defaultBot } from "@/lib/validation";

export async function openAdminWorkspace() {
  const user = await requireUser();
  const workspace = await rpc<{ businessId: string; botId: string | null }>(
    "rag_create_admin_workspace",
    { p_actor: user.id, p_draft: defaultBot("React") },
  );
  const path = "/app/" + workspace.businessId + "/bots";
  redirect(workspace.botId ? path + "?bot=" + workspace.botId : path);
}
