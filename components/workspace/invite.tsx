"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ActionForm, actionData } from "./shared";
const storageKey = "rag-studio-invitation";
export function Invite({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const token = location.hash.slice(1);
    if (/^inv_[A-Za-z0-9_-]{43}$/.test(token)) {
      sessionStorage.setItem(storageKey, token);
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  return signedIn ? (
    <div className="docs-links">
      <ActionForm
        label="Accept invitation"
        refresh={false}
        onSubmit={async () => {
          const token = sessionStorage.getItem(storageKey);
          if (!token)
            throw new Error(
              "Open the invitation link from your workspace owner.",
            );
          const { id } = await actionData<{ id: string }>(null, "accept", {
            token,
          });
          sessionStorage.removeItem(storageKey);
          router.push("/app/" + id + "/overview");
          router.refresh();
        }}
      />
    </div>
  ) : (
    <>
      <p>Use the email address the workspace invited.</p>
      <div className="docs-links">
        <Link className="button dark" href="/sign-in?next=/invite">
          Sign in
        </Link>
        <Link className="button outline" href="/register?next=/invite">
          Create account
        </Link>
      </div>
    </>
  );
}
