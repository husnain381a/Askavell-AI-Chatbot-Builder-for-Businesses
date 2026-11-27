"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Clock3, ShieldCheck } from "lucide-react";
import type { Tenant } from "@/lib/workspace-types";
import {
  ActionForm,
  actionData,
  appFields,
  Heading,
  ProfileFields,
  StatusPill,
} from "./shared";

export function Application({ tenant }: { tenant?: Tenant }) {
  const router = useRouter();
  const businessId = tenant?.id ?? null;
  const status = tenant?.status;
  return (
    <>
      <Heading
        title={tenant ? "Business application" : "Register your business"}
        body={
          tenant ? tenant.name : "Submit your business for platform approval."
        }
        action={status && <StatusPill value={status} />}
      />
      <div className="workspace-grid application-grid">
        {(!tenant ||
          (tenant.role === "owner" &&
            (status === "pending" || status === "rejected"))) && (
          <section className="panel">
            <h2>Business details</h2>
            <ActionForm
              label={
                !tenant
                  ? "Submit application"
                  : status === "rejected"
                    ? "Resubmit application"
                    : "Update details"
              }
              onSubmit={async (form) => {
                const result = await actionData<{ id: string }>(
                  businessId,
                  tenant ? "application_update" : "apply",
                  appFields(form),
                );
                if (!tenant) router.push("/app/" + result.id + "/overview");
                return tenant
                  ? "Application details updated."
                  : "Application submitted.";
              }}
            >
              <ProfileFields item={tenant} />
            </ActionForm>
          </section>
        )}
        <section className="panel application-status">
          <span className="panel-icon">
            {tenant ? <Clock3 size={22} /> : <ShieldCheck size={22} />}
          </span>
          <h2>
            {status === "suspended"
              ? "Workspace suspended"
              : status === "rejected"
                ? "Application returned"
                : status === "pending"
                  ? "Application in review"
                  : "Approval process"}
          </h2>
          <p>
            {status === "suspended"
              ? "Publishing and processing are paused. A platform admin can reinstate access."
              : status === "rejected"
                ? "Review the note and resubmit your details when you’re ready."
                : status === "pending"
                  ? "You can update your details while a platform administrator reviews the application."
                  : "An administrator reviews the details. Approved teams can connect providers, add knowledge and publish bots."}
          </p>
          {tenant?.applicant_note && (
            <p className="info-banner">{tenant.applicant_note}</p>
          )}
          <Link className="inline-link" href="/docs">
            View setup guide <ArrowUpRight size={15} />
          </Link>
        </section>
      </div>
    </>
  );
}
