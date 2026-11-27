import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";

export async function openDatabase() {
  const database = new PGlite({ extensions: { vector } });
  try {
    await database.exec(
      await readFile(new URL("./supabase-stubs.sql", import.meta.url), "utf8"),
    );
    const queue =
      process.env.RAG_TEST_PGMQ_SQL ??
      new URL("./queue-stub.sql", import.meta.url);
    await database.exec(await readFile(queue, "utf8"));
    const directory = new URL("../supabase/migrations/", import.meta.url);
    for (const file of (await readdir(directory))
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      const migration = await readFile(new URL(file, directory), "utf8");
      try {
        await database.exec(
          migration.replace("create extension if not exists pgmq;", ""),
        );
      } catch (error) {
        throw new Error("Migration failed: " + file, { cause: error });
      }
    }
    return database;
  } catch (error) {
    await database.close();
    throw error;
  }
}
