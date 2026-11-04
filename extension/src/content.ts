const TICK_MS = 10_000;

function tick() {
  void chrome.runtime.sendMessage({
    type: "NETACAD_TICK",
    url: location.href,
    tabVisible: document.visibilityState === "visible",
  });
}

tick();
setInterval(tick, TICK_MS);
document.addEventListener("visibilitychange", tick);

chrome.runtime.onMessage.addListener((message: { type?: string; text?: string }) => {
  if (message.type === "REQUEST_TICK") {
    tick();
    return;
  }
  if (message.type === "TOAST" && message.text) {
    showToast(message.text);
  }
});

function showToast(text: string) {
  const existing = document.getElementById("monitor-toast");
  existing?.remove();

  const el = document.createElement("div");
  el.id = "monitor-toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  el.style.cssText = [
    "position:fixed",
    "z-index:2147483647",
    "right:16px",
    "bottom:16px",
    "max-width:320px",
    "padding:12px 14px",
    "background:#0f1011",
    "color:#f7f8f8",
    "border:1px solid #23252a",
    "border-radius:8px",
    "font:500 13px/1.4 Inter,system-ui,sans-serif",
    "box-shadow:0 8px 24px rgba(0,0,0,.4)",
    "pointer-events:none",
  ].join(";");
  document.documentElement.appendChild(el);
  window.setTimeout(() => el.remove(), 6000);
}
