"use client";
import { Boxes, KeyRound } from "lucide-react";
import { modelFor, models } from "@/lib/models";
import type { Connection } from "@/lib/workspace-types";
import {
  ActionForm,
  actionData,
  date,
  Empty,
  getText,
  Heading,
  StatusPill,
} from "./shared";

function CredentialFields({ connection }: { connection?: Connection }) {
  return (
    <>
      <div className="field-grid">
        <label>
          Connection label
          <input
            name="label"
            required
            maxLength={80}
            defaultValue={connection?.label}
            placeholder="Support chat"
          />
        </label>
        <label>
          Provider and model
          <select
            required
            name="profile"
            defaultValue={connection?.profile ?? ""}
            disabled={Boolean(connection)}
          >
            <option value="" disabled>
              Select capability and model
            </option>
            {["generation", "embedding"].map((capability) => (
              <optgroup
                key={capability}
                label={
                  capability === "generation" ? "Chat generation" : "Embeddings"
                }
              >
                {models
                  .filter((model) => model.capability === capability)
                  .map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.provider} · {model.model}
                      {model.dimension ? " · " + model.dimension + "d" : ""}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <label>
        {connection ? "New API key" : "Provider API key"}
        <input
          name="key"
          type="password"
          required
          minLength={8}
          maxLength={4000}
          autoComplete="off"
        />
      </label>
    </>
  );
}
export function Providers({
  connections,
  business,
  admin,
}: {
  connections: Connection[];
  business: string;
  admin: boolean;
}) {
  return (
    <>
      <Heading
        title="AI providers"
        body="Connect the models that index knowledge and generate answers."
      />
      <p className="info-banner">
        The embedding provider receives source text and search queries. The
        generation provider receives retrieved passages and the visitor’s
        question. Test and production calls use your connected account and may
        count toward its bill.
      </p>
      {admin && (
        <details className="panel disclosure">
          <summary>
            <KeyRound size={19} /> Add a connection
          </summary>
          <ActionForm
            label="Verify and save"
            reset
            onSubmit={async (form) => {
              const mode = getText(form, "mode") === "test" ? "test" : "save";
              await actionData(business, "connection_save", {
                mode,
                profile: getText(form, "profile"),
                label: getText(form, "label"),
                key: getText(form, "key"),
              });
              return mode === "test"
                ? "The provider verified this model. Enter the key again to save it."
                : "Connection verified.";
            }}
          >
            <CredentialFields />
            <button className="button outline" name="mode" value="test">
              Test only
            </button>
          </ActionForm>
        </details>
      )}
      {connections.length ? (
        <div className="list-stack">
          {connections.map((item) => {
            const model = modelFor(item.profile);
            return (
              <details className="panel source-card" key={item.id}>
                <summary>
                  <span className="row-symbol">
                    <Boxes size={18} />
                  </span>
                  <span className="source-name">
                    <strong>{item.label}</strong>
                    <small>
                      {model?.provider} · {model?.model} · {item.masked}
                    </small>
                  </span>
                  <StatusPill value={item.state} />
                </summary>
                <div className="source-detail">
                  <dl className="facts">
                    <div>
                      <dt>Capability</dt>
                      <dd>{model?.capability}</dd>
                    </div>
                    <div>
                      <dt>Vector dimension</dt>
                      <dd>{model?.dimension ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Verified</dt>
                      <dd>{date(item.tested_at)}</dd>
                    </div>
                  </dl>
                  {model?.method && (
                    <p className="muted">
                      {model.method}. Switching to a different embedding profile
                      requires reindexing and a new release.
                    </p>
                  )}
                  {admin && (
                    <>
                      <ActionForm
                        label="Verify and rotate"
                        reset
                        onSubmit={(form) =>
                          actionData(business, "connection_save", {
                            id: item.id,
                            profile: item.profile,
                            label: getText(form, "label"),
                            key: getText(form, "key"),
                          })
                        }
                      >
                        <CredentialFields connection={item} />
                      </ActionForm>
                      {item.state === "verified" && (
                        <ActionForm
                          quiet
                          danger
                          label="Revoke connection"
                          confirm="Revoke this key and disable live bots that use it?"
                          onSubmit={() =>
                            actionData(business, "connection_revoke", {
                              id: item.id,
                            })
                          }
                        />
                      )}
                    </>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <Empty
          title="No connected models"
          body="Connect a generation model and an embedding model. They can come from different providers."
        />
      )}
    </>
  );
}
