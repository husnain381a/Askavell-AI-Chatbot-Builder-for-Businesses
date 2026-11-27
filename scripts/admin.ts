import { rpc } from "../lib/server/db";
const email = process.argv[2];
if (!email || !email.includes("@")) {
  console.error("Usage: npm run admin -- verified-email@example.com");
  process.exitCode = 1;
} else {
  try {
    await rpc("rag_bootstrap_admin", { p_email: email });
    console.info("Platform admin granted to the verified account.");
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "The command failed.",
    );
    process.exitCode = 1;
  }
}
