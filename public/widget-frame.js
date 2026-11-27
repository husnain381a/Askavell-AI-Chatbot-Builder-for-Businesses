(() => {
  "use strict";
  const config = JSON.parse(document.body.dataset.widget);
  const $ = (id) => document.getElementById(id);
  const opener = $("open"),
    chat = $("chat"),
    composer = $("compose"),
    messages = $("messages"),
    field = $("message");
  const send = $("send"),
    notice = $("notice");
  let confirmedOrigin,
    token,
    expires = 0,
    session,
    controller;
  function notify(payload, target = confirmedOrigin) {
    if (target)
      window.parent.postMessage(
        { ...payload, widgetId: config.widgetId },
        target,
      );
  }
  for (const origin of config.origins)
    notify({ type: "rag:ready", position: config.position }, origin);
  window.addEventListener("message", (event) => {
    if (
      event.source !== window.parent ||
      !config.origins.includes(event.origin) ||
      event.data?.widgetId !== config.widgetId ||
      event.data?.type !== "rag:parent"
    )
      return;
    confirmedOrigin = event.origin;
  });
  function expanded(value) {
    opener.hidden = value;
    chat.hidden = !value;
    opener.setAttribute("aria-expanded", String(value));
    notify({ type: "rag:resize", expanded: value });
    requestAnimationFrame(() => (value ? field.focus() : opener.focus()));
  }
  opener.addEventListener("click", () => {
    if (confirmedOrigin) expanded(true);
  });
  $("close").addEventListener("click", () => expanded(false));
  chat.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      expanded(false);
    }
  });
  function append(tag, value, style, parent = messages) {
    const element = document.createElement(tag);
    element.textContent = value;
    if (style) element.className = style;
    parent.appendChild(element);
    return element;
  }
  function reset() {
    controller?.abort();
    controller = undefined;
    session = undefined;
    notice.textContent = "";
    send.disabled = false;
    field.value = "";
    messages.replaceChildren();
    append("p", config.greeting, "greeting");
    field.focus();
  }
  $("reset").addEventListener("click", reset);
  async function grant(signal) {
    if (token && expires > Date.now() + 5000) return token;
    if (!confirmedOrigin)
      throw Error("Support chat is unavailable on this page.");
    const response = await fetch("/api/widget/session", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widgetId: config.widgetId,
        parentOrigin: confirmedOrigin,
      }),
    });
    if (!response.ok) throw Error("Support chat is temporarily unavailable.");
    const result = await response.json();
    session = undefined;
    token = result.token;
    expires = result.expires;
    return token;
  }
  function link(value, label, parent) {
    try {
      const url = new URL(value);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        return false;
      const element = append("a", label, "", parent);
      element.href = url.href;
      element.target = "_blank";
      element.rel = "noopener noreferrer";
      return true;
    } catch {
      return false;
    }
  }
  async function showStream(body, answer, signal) {
    let buffer = "",
      complete = false,
      draft = "";
    const reader = body.pipeThrough(new TextDecoderStream()).getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        signal.throwIfAborted();
        buffer += value;
        if (buffer.length > 65536) throw Error("The reply could not be read.");
        let boundary;
        while ((boundary = buffer.indexOf("\n\n")) >= 0) {
          const lines = buffer.slice(0, boundary).split("\n");
          buffer = buffer.slice(boundary + 2);
          const event = lines
            .find((line) => line.startsWith("event: "))
            ?.slice(7);
          const encoded = lines
            .find((line) => line.startsWith("data: "))
            ?.slice(6);
          if (!event || !encoded) continue;
          const data = JSON.parse(encoded);
          if (event === "delta") {
            draft += data.text;
            answer.textContent = draft.replace(/\[\[(\d+)\]\]/g, "[$1]");
          }
          if (event === "error") {
            if (data.error?.code === "session_unavailable") session = undefined;
            if (data.error?.code === "unavailable") {
              session = undefined;
              token = undefined;
            }
            throw Error(data.error?.message ?? "The reply was interrupted.");
          }
          if (event === "complete") {
            complete = true;
            session = data.sessionId;
            answer.textContent = data.answer;
            if (data.citations?.length) {
              const refs = append("ul", "", "citations", answer.parentNode);
              for (const citation of data.citations) {
                const row = append("li", "", "", refs);
                const label =
                  citation.id +
                  ". " +
                  citation.title +
                  (citation.page ? " · p. " + citation.page : "");
                if (!citation.url || !link(citation.url, label, row))
                  append("span", label, "", row);
              }
            }
            if (data.supportUrl)
              link(data.supportUrl, "Contact support", answer.parentNode);
          }
        }
        messages.scrollTop = messages.scrollHeight;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    if (!complete) throw Error("The reply was interrupted. Try again.");
  }
  composer.addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = field.value.trim();
    if (!question || controller) return;
    const request = new AbortController();
    controller = request;
    send.disabled = true;
    field.value = "";
    notice.textContent = "";
    append("p", question, "question");
    const box = append("article", "", "answer");
    const answer = append("p", "Retrieving sources…", "", box);
    messages.scrollTop = messages.scrollHeight;
    try {
      const apiToken = await grant(request.signal);
      const response = await fetch("/api/widget/chat", {
        method: "POST",
        signal: request.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + apiToken,
        },
        body: JSON.stringify({
          message: question,
          sessionId: session,
          stream: true,
        }),
      });
      if (!response.ok || !response.body) {
        if (response.status === 404 || response.status === 409) {
          session = undefined;
          token = undefined;
        }
        const body = await response.json();
        throw Error(
          body.error?.message ?? "Support chat is temporarily unavailable.",
        );
      }
      await showStream(response.body, answer, request.signal);
    } catch (error) {
      if (!request.signal.aborted) {
        box.remove();
        notice.textContent = error.message || "Try again.";
      }
    } finally {
      if (controller === request) {
        controller = undefined;
        send.disabled = false;
      }
    }
  });
})();
