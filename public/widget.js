(() => {
  "use strict";
  const script = document.currentScript;
  const id = script?.dataset.ragWidget;
  if (
    !/^[0-9a-f-]{36}$/i.test(id || "") ||
    document.querySelector('iframe[data-rag-instance="' + id + '"]')
  )
    return;
  const platform = new URL(script.src).origin;
  const frame = document.createElement("iframe");
  frame.title = "Support assistant";
  frame.dataset.ragInstance = id;
  frame.referrerPolicy = "origin";
  frame.setAttribute(
    "sandbox",
    "allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox",
  );
  frame.src =
    platform +
    "/widget/" +
    id +
    "?origin=" +
    encodeURIComponent(location.origin);
  const style = frame.style;
  Object.assign(style, {
    position: "fixed",
    border: "0",
    background: "transparent",
    zIndex: "2147483000",
    bottom: "12px",
    width: "68px",
    height: "68px",
    maxWidth: "calc(100vw - 24px)",
    maxHeight: "calc(100dvh - 24px)",
    borderRadius: "15px",
    colorScheme: "normal",
  });
  style[script.dataset.position === "left" ? "left" : "right"] = "12px";
  function onMessage(event) {
    if (
      event.source !== frame.contentWindow ||
      event.origin !== platform ||
      event.data?.widgetId !== id
    )
      return;
    if (event.data.type === "rag:ready") {
      if (event.data.position === "right" || event.data.position === "left") {
        style.left = event.data.position === "left" ? "12px" : "auto";
        style.right = event.data.position === "right" ? "12px" : "auto";
      }
      frame.contentWindow.postMessage(
        { type: "rag:parent", widgetId: id },
        platform,
      );
    }
    if (
      event.data.type === "rag:resize" &&
      typeof event.data.expanded === "boolean"
    ) {
      style.width = event.data.expanded ? "385px" : "68px";
      style.height = event.data.expanded ? "545px" : "68px";
    }
  }
  window.addEventListener("message", onMessage);
  const attach = () => document.body.appendChild(frame);
  if (document.body) attach();
  else document.addEventListener("DOMContentLoaded", attach, { once: true });
})();
