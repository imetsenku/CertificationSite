import { createClerkClient } from "@clerk/chrome-extension/client";
import { clerkAppearance } from "../../web/lib/clerk-appearance";
import type { StoredState } from "./types";

const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const clerkFrontendHost = process.env.CLERK_FRONTEND_HOST;
const POPUP_URL = chrome.runtime.getURL("popup.html");
const STORAGE_JWT_KEY = `${clerkFrontendHost}|__clerk_client_jwt|v2`;

const clerk = createClerkClient({ publishableKey });
const app = document.getElementById("app") as HTMLDivElement;
let renderGen = 0;

async function persistSessionForBackground() {
  if (!clerkFrontendHost) return;
  const url = `https://${clerkFrontendHost}`;
  const names = ["__clerk_db_jwt", "__client"];
  for (const name of names) {
    const cookie = await chrome.cookies.get({ url, name });
    if (cookie?.value) {
      await chrome.storage.local.set({ [STORAGE_JWT_KEY]: cookie.value });
      return;
    }
  }
}

async function render() {
  const gen = ++renderGen;
  app.replaceChildren();

  if (!clerk.user) {
    const mount = document.createElement("div");
    mount.id = "clerk-mount";
    app.append(
      heading("Monitor"),
      p("Sign in as a student. Professors use the website."),
      mount,
    );
    clerk.mountSignIn(mount, {
      appearance: clerkAppearance,
      signUpUrl: POPUP_URL,
      forceRedirectUrl: POPUP_URL,
    });
    return;
  }

  void persistSessionForBackground();
  const state = await requestState();
  if (gen !== renderGen) return;

  const name =
    clerk.user.firstName ??
    clerk.user.primaryEmailAddress?.emailAddress ??
    "Student";

  if (!state.consented || !state.enrollment) {
    renderJoin(name, state);
    return;
  }

  renderStatus(name, state);
}

function renderJoin(name: string, state: StoredState) {
  const form = document.createElement("form");
  const code = document.createElement("input");
  code.id = "join-code";
  code.name = "joinCode";
  code.placeholder = "A4T-294G";
  code.autocomplete = "off";
  code.required = true;
  code.maxLength = 8;

  const consent = document.createElement("input");
  consent.type = "checkbox";
  consent.id = "consent";
  consent.required = true;

  const consentLabel = document.createElement("label");
  consentLabel.htmlFor = "consent";
  consentLabel.className = "consent";
  consentLabel.append(
    consent,
    document.createTextNode(
      " I understand this only tracks how I use NetAcad (time and focus). It does not see my password or course files.",
    ),
  );

  const error = document.createElement("p");
  error.className = "error";
  error.hidden = true;

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "btn-primary";
  submit.textContent = "Join class";

  form.append(label("Class code", code), consentLabel, error, submit);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    void (async () => {
      await persistSessionForBackground();
      const token = (await clerk.session?.getToken()) ?? undefined;
      chrome.runtime.sendMessage(
        { type: "JOIN", joinCode: code.value.trim(), token },
        (response: { ok?: boolean; error?: string }) => {
          submit.disabled = false;
          if (!response?.ok) {
            error.textContent = response?.error ?? "Could not join.";
            error.hidden = false;
            return;
          }
          void render();
        },
      );
    })();
  });

  app.append(
    heading("Monitor"),
    p(`Signed in as ${name}. Join the class your professor created.`),
    form,
    signOutButton(),
  );
  if (state.lastMessage && !state.enrollment) {
    error.textContent = state.lastMessage;
    error.hidden = false;
  }
}

function renderStatus(name: string, state: StoredState) {
  const enrollment = state.enrollment;
  const status = document.createElement("p");
  status.className = `status status-${state.status}`;
  status.textContent = labelFor(state.status);

  const detail = document.createElement("p");
  detail.className = "muted";
  detail.textContent =
    state.lastMessage || "Open your assigned NetAcad course to start time.";

  app.append(heading("Monitor"), p(`Hi ${name}`), status, detail);

  if (enrollment) {
    const meta = document.createElement("dl");
    meta.className = "meta";
    meta.append(
      dtDd("Class", enrollment.className),
      dtDd("Code", enrollment.joinCode),
      dtDd("Course id", enrollment.netacadCourseId),
    );
    app.append(meta);
  }

  app.append(signOutButton());
}

function heading(text: string) {
  const el = document.createElement("h1");
  el.textContent = text;
  return el;
}

function p(text: string) {
  const el = document.createElement("p");
  el.className = "lead";
  el.textContent = text;
  return el;
}

function label(text: string, input: HTMLInputElement) {
  const el = document.createElement("label");
  el.className = "field-label";
  const span = document.createElement("span");
  span.textContent = text;
  el.append(span, input);
  return el;
}

function dtDd(term: string, value: string) {
  const wrap = document.createDocumentFragment();
  const dt = document.createElement("dt");
  dt.textContent = term;
  const dd = document.createElement("dd");
  dd.className = "mono";
  dd.textContent = value;
  wrap.append(dt, dd);
  return wrap;
}

function signOutButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-secondary";
  button.textContent = "Sign out";
  button.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "SIGN_OUT" }, () => {
      void clerk.signOut({ redirectUrl: POPUP_URL });
    });
  });
  return button;
}

function labelFor(status: StoredState["status"]) {
  if (status === "tracking") return "Tracking";
  if (status === "idle") return "Idle";
  if (status === "warning") return "Warning";
  if (status === "paused") return "Paused";
  return "Set up";
}

function requestState(): Promise<StoredState> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_STATE" }, (state: StoredState) => {
      resolve(
        state ?? {
          consented: false,
          enrollment: null,
          status: "needs_setup",
          pauseReason: null,
          lastMessage: "",
        },
      );
    });
  });
}

async function consumeTicketIfPresent() {
  const ticket = new URLSearchParams(location.search).get("__clerk_ticket");
  if (!ticket || clerk.user || !clerk.client) return;
  const attempt = await clerk.client.signIn.create({
    strategy: "ticket",
    ticket,
  });
  if (attempt.status === "complete" && attempt.createdSessionId) {
    await clerk.setActive({ session: attempt.createdSessionId });
    await persistSessionForBackground();
  }
}

clerk
  .load({
    appearance: clerkAppearance,
    afterSignOutUrl: POPUP_URL,
    signInForceRedirectUrl: POPUP_URL,
    signUpForceRedirectUrl: POPUP_URL,
    allowedRedirectProtocols: ["chrome-extension:"],
  })
  .then(async () => {
    try {
      await consumeTicketIfPresent();
    } catch {
      // Invalid or already-used ticket; show the normal sign-in form.
    }
    clerk.addListener(() => {
      void render();
    });
    chrome.storage.onChanged.addListener(() => {
      if (clerk.user) void render();
    });
    void render();
  })
  .catch((error: unknown) => {
    app.textContent =
      error instanceof Error ? error.message : "Could not start Clerk.";
  });
