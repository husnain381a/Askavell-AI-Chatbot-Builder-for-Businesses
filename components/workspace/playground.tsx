"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowUp,
  Bot as BotIcon,
  FileText,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { ChatResult } from "@/lib/chat-contract";
import { readSse } from "@/lib/sse";
import type { Bot } from "@/lib/workspace-types";
import { BotPicker } from "./bots";
import { Empty, Heading, requestData } from "./shared";

type Message = {
  question: string;
  provisional?: string;
  result?: ChatResult;
  error?: string;
};
function Chat({
  business,
  bot,
  privateWorkspace,
}: {
  business: string;
  bot: Bot;
  privateWorkspace: boolean;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [visitorOnly, setVisitor] = useState(!privateWorkspace);
  const [debug, setDebug] = useState(false);
  const [info, setInfo] = useState("");
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const session = useRef<string>(undefined);
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(
    () => end.current?.scrollIntoView({ block: "nearest" }),
    [messages.length],
  );
  function reset() {
    generation.current++;
    request.current?.abort();
    request.current = null;
    session.current = undefined;
    setMessages([]);
    setInput("");
    setBusy(false);
    setInfo("");
  }
  const mode = {
    businessId: business,
    botId: bot.id,
    live,
    visitorOnly,
    debug,
  };
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (!message || request.current) return;
    const sequence = ++generation.current;
    const controller = new AbortController();
    request.current = controller;
    setInput("");
    setBusy(true);
    setInfo("");
    setMessages((items) => [...items, { question: message }]);
    function update(patch: (current: Message) => Message) {
      if (generation.current === sequence)
        setMessages((items) =>
          items.map((item, index) =>
            index === items.length - 1 ? patch(item) : item,
          ),
        );
    }
    try {
      const response = await fetch("/api/playground", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...mode,
          input: { message, sessionId: session.current, stream: true },
        }),
      });
      if (
        !response.ok ||
        !response.body ||
        !response.headers.get("content-type")?.includes("text/event-stream")
      ) {
        const body = await response.json();
        if (body.error?.code === "session_unavailable")
          session.current = undefined;
        throw new Error(body.error?.message ?? "The reply could not start.");
      }
      let complete = false;
      for await (const event of readSse(response.body)) {
        if (event.event === "delta") {
          const { text } = JSON.parse(event.data) as { text: string };
          update((item) => ({
            ...item,
            provisional: (item.provisional ?? "") + text,
          }));
        } else if (event.event === "complete") {
          const result = JSON.parse(event.data) as ChatResult;
          session.current = result.sessionId;
          complete = true;
          update((item) => ({ ...item, provisional: undefined, result }));
        } else if (event.event === "error") {
          const body = JSON.parse(event.data);
          if (body.error?.code === "session_unavailable")
            session.current = undefined;
          throw new Error(body.error?.message ?? "The reply was interrupted.");
        }
      }
      if (!complete) throw new Error("The reply was interrupted. Try again.");
    } catch (error) {
      if (!controller.signal.aborted)
        update((item) => ({
          ...item,
          provisional: undefined,
          error: error instanceof Error ? error.message : "Try again.",
        }));
    } finally {
      if (generation.current === sequence) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  async function feedback(requestId: string, value: 1 | -1) {
    try {
      await requestData(
        "/api/playground",
        { ...mode, requestId, value },
        "PATCH",
      );
      setRatings((items) => ({ ...items, [requestId]: value }));
      setInfo("Feedback saved.");
    } catch (error) {
      setInfo(
        error instanceof Error ? error.message : "Feedback could not be saved.",
      );
    }
  }
  const greeting = bot.draft.greeting;
  return (
    <>
      <div className="panel chat-options">
        {!privateWorkspace && (
          <>
            <label>
              Configuration
              <select
                value={live ? "live" : "draft"}
                onChange={(event) => {
                  reset();
                  setLive(event.target.value === "live");
                }}
              >
                <option value="draft">Draft</option>
                <option value="live" disabled={!bot.live_enabled}>
                  Live release
                </option>
              </select>
            </label>
            <label>
              Source visibility
              <select
                value={visitorOnly ? "visitor" : "internal"}
                onChange={(event) => {
                  reset();
                  setVisitor(event.target.value === "visitor");
                }}
              >
                <option value="visitor">Visitor preview</option>
                <option value="internal">All assigned sources</option>
              </select>
            </label>
          </>
        )}
        <label className="check-option">
          <input
            type="checkbox"
            checked={debug}
            onChange={(event) => setDebug(event.target.checked)}
          />{" "}
          Show retrieval debug
        </label>
        <button
          className="button outline"
          onClick={() => {
            reset();
            composer.current?.focus();
          }}
        >
          <RotateCcw size={15} /> Reset chat
        </button>
      </div>
      <section className="panel chat-panel" aria-label="Chat playground">
        <header className="chat-panel-head">
          <span className="row-symbol">
            <BotIcon size={19} />
          </span>
          <div>
            <h2>{bot.name}</h2>
            <p>
              {live ? "Live release" : "Draft"} ·{" "}
              {visitorOnly ? "Visitor preview" : "Workspace preview"}
            </p>
          </div>
        </header>
        <div
          className="chat-log"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {!live && <p className="chat-greeting">{greeting}</p>}
          {messages.map((item, index) => (
            <div className="chat-turn" key={index}>
              <p className="chat-question">{item.question}</p>
              {item.error ? (
                <p className="error-banner">{item.error}</p>
              ) : (
                <article className="chat-answer">
                  <BotIcon size={18} />
                  <div>
                    <p>
                      {item.result?.answer ??
                        item.provisional ??
                        "Retrieving sources…"}
                    </p>
                    {item.result?.citations.length ? (
                      <ul className="citations">
                        {item.result.citations.map(
                          ({ id, title, page, url }) => (
                            <li key={id}>
                              {url ? (
                                <a href={url} rel="noreferrer" target="_blank">
                                  <FileText size={14} />
                                  {id}. {title}
                                  {page ? " · p. " + page : ""}
                                </a>
                              ) : (
                                <span>
                                  <FileText size={14} />
                                  {id}. {title}
                                  {page ? " · p. " + page : ""}
                                </span>
                              )}
                            </li>
                          ),
                        )}
                      </ul>
                    ) : null}
                    {item.result?.supportUrl && (
                      <a
                        className="inline-link"
                        href={item.result.supportUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Contact support
                      </a>
                    )}
                    {item.result && (
                      <div className="chat-usage">
                        <span>{item.result.usage.latencyMs} ms</span>
                        {item.result.usage.inputTokens !== undefined && (
                          <span>
                            {item.result.usage.inputTokens} input tokens
                          </span>
                        )}
                        {item.result.usage.outputTokens !== undefined && (
                          <span>
                            {item.result.usage.outputTokens} output tokens
                          </span>
                        )}
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Helpful answer"
                          aria-pressed={ratings[item.result.requestId] === 1}
                          onClick={() =>
                            void feedback(item.result!.requestId, 1)
                          }
                        >
                          <ThumbsUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Unhelpful answer"
                          aria-pressed={ratings[item.result.requestId] === -1}
                          onClick={() =>
                            void feedback(item.result!.requestId, -1)
                          }
                        >
                          <ThumbsDown size={14} />
                        </button>
                      </div>
                    )}
                    {debug && item.result?.evidence && (
                      <details className="settings-details">
                        <summary>
                          Retrieved evidence ({item.result.evidence.length})
                        </summary>
                        {item.result.evidence.map((item, index) => (
                          <div className="evidence" key={index}>
                            <strong>
                              {item.title} · {item.score.toFixed(3)}
                            </strong>
                            <p>{item.excerpt}</p>
                          </div>
                        ))}
                      </details>
                    )}
                  </div>
                </article>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>
        <form className="chat-composer" onSubmit={send}>
          <label htmlFor="chat-input" className="sr-only">
            Ask a question
          </label>
          <textarea
            id="chat-input"
            rows={2}
            maxLength={4000}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask a question…"
            ref={composer}
          />
          <button
            className="button dark"
            disabled={busy || !input.trim()}
            aria-label="Send message"
          >
            <ArrowUp size={18} />
          </button>
        </form>
        {info && (
          <p className="muted" role="status">
            {info}
          </p>
        )}
      </section>
    </>
  );
}
export function Playground({
  business,
  bot,
  bots,
  edit,
  privateWorkspace = false,
}: {
  business: string;
  bot?: Bot;
  bots: Bot[];
  edit: boolean;
  privateWorkspace?: boolean;
}) {
  return (
    <>
      <Heading
        title="Playground"
        body="Test what the assistant answers and where it found the evidence."
        action={
          bot && (
            <BotPicker
              bots={bots}
              selected={bot}
              path={"/app/" + business + "/playground"}
            />
          )
        }
      />
      {!edit ? (
        <Empty
          title="Playground access"
          body="Owners, admins, and editors can run playground tests."
        />
      ) : !bot ? (
        <Empty
          title="No bot to test"
          body="Create a bot draft and assign at least one indexed source."
        />
      ) : (
        <Chat
          business={business}
          bot={bot}
          privateWorkspace={privateWorkspace}
        />
      )}
    </>
  );
}
