const { RAG_API_KEY, RAG_BOT_ID, RAG_ORIGIN } = process.env;
if (!RAG_API_KEY || !RAG_BOT_ID || !RAG_ORIGIN) {
  throw new Error(
    "Set RAG_API_KEY, RAG_BOT_ID, and RAG_ORIGIN in the server environment.",
  );
}
const response = await fetch(
  new URL(
    "/api/v1/bots/" + encodeURIComponent(RAG_BOT_ID) + "/chat",
    RAG_ORIGIN,
  ),
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + RAG_API_KEY,
    },
    body: JSON.stringify({
      message: process.argv[2] ?? "What is your returns policy?",
      stream: false,
    }),
  },
);
const result = await response.json();
if (!response.ok) {
  console.error(result.requestId, result.error?.code, result.error?.message);
  process.exitCode = 1;
} else {
  console.log(result.answer);
  for (const item of result.citations) {
    console.log(
      item.id + ".",
      item.title,
      item.page ? "Page " + item.page : "",
      item.url ?? "",
    );
  }
}
