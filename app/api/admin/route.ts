import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { id, text } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { db, rpc } from "@/lib/server/db";
import { fail, json, parseJson, validate } from "@/lib/server/http";
import { sameOrigin } from "@/lib/server/security";

const input = z.object({
  businessId: id,
  action: z.enum(["approve", "reject", "suspend", "reinstate"]),
  note: text(700, 0),
  reason: text(700, 0),
});
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const { businessId, action, note, reason } = validate(
      input,
      await parseJson(request, 4000),
    );
    if (action === "approve") {
      const account = await rpc<{
        accountId: string | null;
        needsActivation: boolean;
      } | null>("rag_review_contact", {
        p_actor: user.id,
        p_business: businessId,
      });
      if (account?.needsActivation && account.accountId) {
        const { error } = await db().auth.admin.updateUserById(
          account.accountId,
          { email_confirm: true },
        );
        if (error) throw new AppError("account_activation_required");
      }
    }
    return json(
      await rpc("rag_admin", {
        p_actor: user.id,
        p_action: action,
        p_business: businessId,
        p_data: { note, reason },
      }),
    );
  } catch (error) {
    return fail(error, randomUUID());
  }
}
