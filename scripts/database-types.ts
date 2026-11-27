import { writeFile } from "node:fs/promises";
import { openDatabase } from "../tests/database-harness";

type Column = {
  table_name: string;
  column_name: string;
  udt_name: string;
  is_nullable: string;
  column_default: string | null;
  is_identity: string;
};
type Relation = {
  table_name: string;
  fk: string;
  target: string;
  columns: string[];
  other_columns: string[];
  one: boolean;
};
type FunctionRow = {
  name: string;
  args: string[] | null;
  arg_types: string[] | null;
  defaults: number;
  result: string;
};
const enums = ["business_status", "team_role"];
function ts(value: string): string {
  if (value.endsWith("[]")) return ts(value.slice(0, -2)) + "[]";
  if (value.startsWith("_")) return ts(value.slice(1)) + "[]";
  const id = value.replace(/^public\./, "");
  if (enums.includes(id)) return 'Database["public"]["Enums"]["' + id + '"]';
  if (
    [
      "int8",
      "int4",
      "int2",
      "integer",
      "bigint",
      "smallint",
      "real",
      "double precision",
      "float4",
      "float8",
      "numeric",
    ].includes(id)
  )
    return "number";
  if (id === "boolean" || id === "bool") return "boolean";
  if (id === "jsonb" || id === "json") return "Json";
  return "string";
}
const db = await openDatabase();
try {
  const { rows: columns } = await db.query<Column>(
    "select table_name,column_name,udt_name,is_nullable,column_default,is_identity from information_schema.columns where table_schema='public' order by table_name,ordinal_position",
  );
  const { rows: relations } = await db.query<Relation>(
    "select src.relname table_name,c.conname fk,dst.relname target," +
      "(select array_agg(a.attname order by p.i) from unnest(c.conkey) with ordinality p(n,i) join pg_attribute a on a.attrelid=c.conrelid and a.attnum=p.n) columns," +
      "(select array_agg(a.attname order by p.i) from unnest(c.confkey) with ordinality p(n,i) join pg_attribute a on a.attrelid=c.confrelid and a.attnum=p.n) other_columns," +
      "exists(select 1 from pg_constraint uq where uq.conrelid=c.conrelid and uq.contype in ('p','u') and uq.conkey=c.conkey) as one " +
      "from pg_constraint c join pg_class src on src.oid=c.conrelid join pg_class dst on dst.oid=c.confrelid " +
      "where c.contype='f' and src.relnamespace='public'::regnamespace and dst.relnamespace='public'::regnamespace order by src.relname,c.conname",
  );
  const { rows: functions } = await db.query<FunctionRow>(
    "select p.proname name,p.proargnames args,p.pronargdefaults defaults,format_type(p.prorettype,null) result," +
      "(select array_agg(format_type(x.a,null) order by x.i) from unnest(p.proargtypes) with ordinality x(a,i)) arg_types " +
      "from pg_proc p where p.pronamespace='public'::regnamespace order by p.proname",
  );
  const { rows: enumRows } = await db.query<{ name: string; values: string[] }>(
    "select t.typname name,array_agg(e.enumlabel order by e.enumsortorder) values from pg_enum e join pg_type t on t.oid=e.enumtypid where t.typnamespace='public'::regnamespace group by t.typname order by t.typname",
  );
  const out = [
    "// Generated from the checked-in PostgreSQL migrations. Run npm run types:db to refresh.",
    "export type Json = null | boolean | number | string | Json[] | { [key: string]: Json | undefined };",
    "export type Database = { public: {",
    "  Tables: {",
  ];
  for (const name of [...new Set(columns.map((column) => column.table_name))]) {
    const fields = columns.filter((column) => column.table_name === name);
    out.push("    " + name + ": {");
    for (const shape of ["Row", "Insert", "Update"]) {
      out.push("      " + shape + ": {");
      for (const field of fields) {
        const nullable = field.is_nullable === "YES";
        const optional =
          shape === "Update" ||
          (shape === "Insert" &&
            (nullable ||
              !!field.column_default ||
              field.is_identity === "YES"));
        out.push(
          "        " +
            field.column_name +
            (optional ? "?" : "") +
            ": " +
            ts(field.udt_name) +
            (nullable ? " | null" : "") +
            ";",
        );
      }
      out.push("      };");
    }
    out.push("      Relationships: [");
    for (const fk of relations.filter((fk) => fk.table_name === name)) {
      const row = {
        foreignKeyName: fk.fk,
        columns: fk.columns,
        isOneToOne: fk.one,
        referencedRelation: fk.target,
        referencedColumns: fk.other_columns,
      };
      out.push("        " + JSON.stringify(row) + ",");
    }
    out.push("      ];", "    };");
  }
  out.push("  };", "  Views: Record<never, never>;", "  Functions: {");
  for (const fn of functions) {
    const args = fn.args ?? [];
    const fields = args.map(
      (name, index) =>
        name +
        (index >= args.length - fn.defaults ? "?" : "") +
        ": " +
        ts(fn.arg_types?.[index] ?? "text"),
    );
    out.push(
      "    " +
        fn.name +
        ": { Args: " +
        (fields.length
          ? "{ " + fields.join("; ") + " }"
          : "Record<never, never>") +
        "; Returns: " +
        ts(fn.result) +
        " };",
    );
  }
  out.push(
    "  };",
    "  Enums: {",
    ...enumRows.map(
      ({ name, values }) =>
        "    " +
        name +
        ": " +
        values.map((value) => JSON.stringify(value)).join(" | ") +
        ";",
    ),
    "  };",
    "  CompositeTypes: Record<never, never>;",
    "} };",
    "",
  );
  await writeFile(
    new URL("../lib/database.generated.ts", import.meta.url),
    out.join("\n"),
  );
} finally {
  await db.close();
}
