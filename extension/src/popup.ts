import { createClerkClient } from "@clerk/chrome-extension/client";
import { clerkAppearance } from "../../web/lib/clerk-appearance";
import {
  captureClerkClientJwtFromFetch,
  persistClerkCookies,
  rememberBearer,
} from "./session";
import type { StoredState } from "./types";

const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const POPUP_URL = chrome.runtime.getURL("popup.html");

captureClerkClientJwtFromFetch();

const clerk = createClerkClient({ publishableKey });
const app = document.getElementById("app") as HTMLDivElement;
let renderGen = 0;
let renderedUserId: string | undefined;
let authView: "sign-in" | "sign-up" = "sign-in";

/** Clerk must not assign location inside a popup. A real navigation reloads sign-in. */
function keepNavigationInsidePopup(to: string) {
  if (to.includes("sign-up") && authView !== "sign-up") {
    authView = "sign-up";
    void render();
    return;
  }
  if (to.includes("sign-in") && authView !== "sign-in") {
    authView = "sign-in";
    void render();
  }
}

async function persistSessionForBackground() {
  await persistClerkCookies();
  const token = (await clerk.session?.getToken()) ?? undefined;
  await rememberBearer(token);
  chrome.runtime.sendMessage({ type: "SESSION", token });
}

async function render() {
  const gen = ++renderGen;
  renderedUserId = clerk.user?.id;
  app.replaceChildren();

  if (!clerk.user) {
    const signingUp = authView === "sign-up";
    const mount = document.createElement("div");
    mount.id = "clerk-mount";
    const switchMode = document.createElement("button");
    switchMode.type = "button";
    switchMode.className = signingUp ? "btn-secondary" : "btn-primary";
    switchMode.textContent = signingUp
      ? "Already have an account? Sign in"
      : "Create a student account";
    switchMode.addEventListener("click", () => {
      authView = signingUp ? "sign-in" : "sign-up";
      void render();
    });
    app.append(
      heading("Monitor"),
      p(
        signingUp
          ? "Create a student account. Use an email that is not your professor login."
          : "Sign in as a student. Professors use the website.",
      ),
      switchMode,
      mount,
    );
    const auth = {
      appearance: {
        ...clerkAppearance,
        elements: {
          ...clerkAppearance.elements,
          footer: { display: "none" },
          footerAction: { display: "none" },
        },
      },
      // Virtual routing keeps email-code steps in this popup. The public prop
      // union only lists hash/path, which navigate the popup and reload sign-in.
      routing: "virtual" as "hash",
    };
    if (signingUp) {
      clerk.mountSignUp(mount, auth);
    } else {
      clerk.mountSignIn(mount, auth);
    }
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
    allowedRedirectProtocols: ["chrome-extension:"],
    routerPush: (to) => {
      keepNavigationInsidePopup(to);
    },
    routerReplace: (to) => {
      keepNavigationInsidePopup(to);
    },
  })
  .then(async () => {
    try {
      await consumeTicketIfPresent();
    } catch {
      // Invalid or already-used ticket; show the normal sign-in form.
    }
    clerk.addListener(({ user }) => {
      const next = user?.id;
      if (next) void persistSessionForBackground();
      if (next === renderedUserId) return;
      void render();
    });
    chrome.storage.onChanged.addListener((changes) => {
      if (!clerk.user) return;
      if (!changes.enrollment && !changes.status && !changes.lastMessage && !changes.consented) {
        return;
      }
      void render();
    });
    void render();
  })
  .catch((error: unknown) => {
    app.textContent =
      error instanceof Error ? error.message : "Could not start Clerk.";
  });
