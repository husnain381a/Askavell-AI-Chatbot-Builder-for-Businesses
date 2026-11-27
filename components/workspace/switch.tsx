"use client";
import { useRouter } from "next/navigation";
import type { Section } from "@/lib/config";
export function WorkspaceSwitch({
  options,
  current,
  section,
}: {
  options: { id: string; name: string }[];
  current?: string;
  section?: Section;
}) {
  const router = useRouter();
  return (
    <label className="workspace-switch">
      Business
      <select
        value={current ?? ""}
        onChange={(event) => {
          const id = event.target.value;
          router.push(
            id ? "/app/" + id + "/" + (section ?? "overview") : "/app?apply=1",
          );
        }}
      >
        <option value="">Select workspace</option>
        {options.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
