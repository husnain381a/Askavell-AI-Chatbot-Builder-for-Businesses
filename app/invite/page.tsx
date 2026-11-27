import { verifiedUser } from "@/lib/server/auth";
import { Invite } from "@/components/workspace/invite";
import { Brand } from "@/components/brand";
export const dynamic = "force-dynamic";
export default async function InvitePage() {
  return (
    <main id="main" className="public-inner docs-wrap">
      <Brand />
      <section>
        <h1 className="docs-title">Team invitation</h1>
        <Invite signedIn={Boolean(await verifiedUser())} />
      </section>
    </main>
  );
}
