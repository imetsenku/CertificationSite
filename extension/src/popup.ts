import { createClerkClient } from "@clerk/chrome-extension/client";
import { PRODUCT_NAME } from "../../web/lib/brand";
import { clerkAppearance } from "../../web/lib/clerk-appearance";
import { displayName, hasPersonName } from "../../web/lib/clerk-name";
import {
  captureClerkClientJwtFromFetch,
  persistClerkCookies,
  rememberBearer,
} from "./session";
import type { Enrollment, StoredState } from "./types";
import { classesForPopup } from "./storage";

const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const POPUP_URL = chrome.runtime.getURL("popup.html");
const API_BASE_URL = process.env.API_BASE_URL.replace(/\/$/, "");
const CLERK_TICKET_KEY = "clerkTicket";

captureClerkClientJwtFromFetch();

const clerk = createClerkClient({ publishableKey });
const app = document.getElementById("app") as HTMLDivElement;
let renderGen = 0;
let renderedUserId: string | undefined;
let authView: "sign-in" | "sign-up" = "sign-in";
let showJoinForm = false;
let hydrateAttempted = false;
let hydrateInFlight = false;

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

function sendRuntimeMessage(message: object, timeoutMs = 8000) {
  return new Promise<unknown>((resolve) => {
    let done = false;
    const finish = (value?: unknown) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(undefined), timeoutMs);
    try {
      chrome.runtime.sendMessage(message, (response) => {
        window.clearTimeout(timer);
        void chrome.runtime.lastError;
        finish(response);
      });
    } catch {
      window.clearTimeout(timer);
      finish(undefined);
    }
  });
}

async function persistSessionForBackground() {
  await persistClerkCookies();
  const token = (await clerk.session?.getToken()) ?? undefined;
  await rememberBearer(token);
  await sendRuntimeMessage({ type: "SESSION", token });
}

function showLoading(text: string) {
  app.replaceChildren();
  app.append(heading(PRODUCT_NAME), p(text));
}

async function render() {
  const gen = ++renderGen;
  renderedUserId = clerk.user?.id;

  if (!clerk.user) {
    hydrateAttempted = false;
    app.replaceChildren();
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
      heading(PRODUCT_NAME),
      p(
        signingUp
          ? "Create a student account with your name. Use an email that is not your professor login."
          : "Sign in as a student. Professors use the website.",
      ),
      googleButton(),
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

  if (!hasPersonName(clerk.user)) {
    renderNameForm();
    return;
  }

  const name = displayName(clerk.user, "Student");
  const state = await requestState();
  if (gen !== renderGen) return;
  const classes = classesForPopup(state);

  if (classes.length === 0 && !hydrateAttempted) {
    showLoading("Loading your classes…");
    if (!hydrateInFlight) {
      hydrateInFlight = true;
      void persistSessionForBackground().finally(() => {
        hydrateInFlight = false;
        hydrateAttempted = true;
        void render();
      });
    }
    return;
  }

  app.replaceChildren();
  if (classes.length === 0) {
    showJoinForm = false;
    renderJoin(name, state, { requireConsent: !state.consented });
    return;
  }

  renderStatus(name, state, classes);
}

function clerkErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "errors" in error) {
    const first = (error as { errors?: { message?: string }[] }).errors?.[0]?.message;
    if (first) return first;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Could not save your name. Try again.";
}

async function syncNameToServer() {
  await persistSessionForBackground();
  const token = (await clerk.session?.getToken()) ?? "";
  if (!token) return;
  await fetch(`${API_BASE_URL}/api/enrollment`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  }).catch(() => undefined);
}

function renderNameForm() {
  app.replaceChildren();
  const first = document.createElement("input");
  first.id = "first-name";
  first.name = "firstName";
  first.type = "text";
  first.autocomplete = "given-name";
  first.required = true;
  first.maxLength = 50;

  const last = document.createElement("input");
  last.id = "last-name";
  last.name = "lastName";
  last.type = "text";
  last.autocomplete = "family-name";
  last.required = true;
  last.maxLength = 50;

  const error = document.createElement("p");
  error.className = "error";
  error.hidden = true;

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "btn-primary";
  submit.textContent = "Save name";

  const form = document.createElement("form");
  form.append(
    label("First name", first),
    label("Last name", last),
    error,
    submit,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    void (async () => {
      try {
        await clerk.user?.update({
          firstName: first.value.trim(),
          lastName: last.value.trim(),
        });
        await clerk.user?.reload();
        await syncNameToServer();
        void render();
      } catch (caught) {
        submit.disabled = false;
        error.textContent = clerkErrorMessage(caught);
        error.hidden = false;
      }
    })();
  });

  app.append(
    heading(PRODUCT_NAME),
    p("Your instructor sees this name on the class roster."),
    form,
    signOutButton(),
  );
}

function renderJoin(
  name: string,
  state: StoredState,
  options: { requireConsent: boolean },
) {
  app.append(
    heading(PRODUCT_NAME),
    p(`Signed in as ${name}. Join the class your professor created.`),
    joinForm(state, options),
    signOutButton(),
  );
}

function joinForm(state: StoredState, options: { requireConsent: boolean }) {
  const form = document.createElement("form");
  const code = document.createElement("input");
  code.id = "join-code";
  code.name = "joinCode";
  code.placeholder = "A4T-294G";
  code.autocomplete = "off";
  code.required = true;
  code.maxLength = 8;

  const error = document.createElement("p");
  error.className = "error";
  error.hidden = true;

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "btn-primary";
  submit.textContent = "Join class";

  form.append(label("Class code", code));
  if (options.requireConsent) {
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
    form.append(consentLabel);
  }
  form.append(error, submit);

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
          showJoinForm = false;
          void render();
        },
      );
    })();
  });

  if (state.lastMessage && !state.enrollment) {
    error.textContent = state.lastMessage;
    error.hidden = false;
  }
  return form;
}

function renderStatus(name: string, state: StoredState, classes: Enrollment[]) {
  const enrollment = state.enrollment;
  const status = document.createElement("p");
  status.className = `status status-${state.status}`;
  status.textContent = labelFor(state.status);

  const detail = document.createElement("p");
  detail.className = "muted";
  detail.textContent =
    studentFacingMessage(state.lastMessage) ||
    "Open your assigned NetAcad course to start time.";

  app.append(heading(PRODUCT_NAME), p(`Hi ${name}`), status, detail, classPicker(state, classes));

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

  if (showJoinForm) {
    app.append(joinForm(state, { requireConsent: !state.consented }));
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn-secondary";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => {
      showJoinForm = false;
      void render();
    });
    app.append(cancel);
  } else {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "btn-secondary";
    add.textContent = "Join another class";
    add.addEventListener("click", () => {
      showJoinForm = true;
      void render();
    });
    app.append(add);
  }

  app.append(signOutButton());
}

function classPicker(state: StoredState, classes: Enrollment[]) {
  const wrap = document.createElement("div");
  wrap.className = "class-list";
  const caption = document.createElement("p");
  caption.className = "section-label";
  caption.textContent = classes.length === 1 ? "Your class" : "Your classes";
  wrap.append(caption);

  for (const item of classes) {
    const selected = item.classId === state.enrollment?.classId;
    const row = document.createElement("div");
    row.className = "class-row";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "class-option";
    button.setAttribute("aria-pressed", selected ? "true" : "false");
    const title = document.createElement("span");
    title.className = "class-name";
    title.textContent = item.className;
    const code = document.createElement("span");
    code.className = "class-code";
    code.textContent = item.joinCode;
    button.append(title, code);
    button.addEventListener("click", () => {
      if (selected) return;
      chrome.runtime.sendMessage({ type: "SELECT_CLASS", classId: item.classId }, () => {
        void render();
      });
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "class-delete";
    remove.textContent = "Delete";
    remove.title = "Remove from this popup. Your instructor keeps the record.";
    remove.addEventListener("click", () => {
      remove.disabled = true;
      void (async () => {
        await persistSessionForBackground();
        const token = (await clerk.session?.getToken()) ?? undefined;
        chrome.runtime.sendMessage(
          { type: "LEAVE_CLASS", classId: item.classId, token },
          (response: { ok?: boolean; error?: string }) => {
            remove.disabled = false;
            if (!response?.ok) {
              const error = document.createElement("p");
              error.className = "error";
              error.textContent = response?.error ?? "Could not remove that class.";
              row.append(error);
              return;
            }
            void render();
          },
        );
      })();
    });

    row.append(button, remove);
    wrap.append(row);
  }
  return wrap;
}

function studentFacingMessage(text: string) {
  if (!text) return "";
  if (
    /host permissions|Could not establish connection|Extension context invalidated|Failed to fetch/i.test(
      text,
    )
  ) {
    return "";
  }
  return text;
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
  if (status === "on_quiz") return "On quiz";
  if (status === "on_exam") return "On exam";
  if (status === "left_quiz") return "Left quiz";
  if (status === "left_exam") return "Left exam";
  if (status === "idle") return "Idle";
  if (status === "warning") return "Warning";
  if (status === "paused") return "Paused";
  return "Set up";
}

function emptyState(): StoredState {
  return {
    consented: false,
    enrollment: null,
    enrollments: [],
    status: "needs_setup",
    pauseReason: null,
    lastMessage: "",
  };
}

async function requestState(): Promise<StoredState> {
  const state = (await sendRuntimeMessage({ type: "GET_STATE" }, 3000)) as StoredState | undefined;
  return state?.status ? state : emptyState();
}

function googleButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-primary";
  button.textContent = "Continue with Google";
  button.addEventListener("click", () => {
    chrome.tabs.create({ url: `${API_BASE_URL}/extension-auth` });
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent =
      `Finish Google in the new tab. This popup will close. Open ${PRODUCT_NAME} again when that tab says you are signed in.`;
    button.replaceWith(note);
  });
  return button;
}

async function acceptTicket(ticket: string) {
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

async function consumeTicketIfPresent() {
  const fromUrl = new URLSearchParams(location.search).get("__clerk_ticket");
  const stored = await chrome.storage.local.get(CLERK_TICKET_KEY);
  const fromStorage =
    typeof stored[CLERK_TICKET_KEY] === "string" ? stored[CLERK_TICKET_KEY] : "";
  if (fromStorage) await chrome.storage.local.remove(CLERK_TICKET_KEY);
  const ticket = fromUrl || fromStorage;
  if (!ticket) return;
  await acceptTicket(ticket);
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
      if (next === renderedUserId) return;
      if (next) void persistSessionForBackground();
      void render();
    });
    chrome.storage.onChanged.addListener((changes) => {
      if (changes[CLERK_TICKET_KEY]?.newValue && !clerk.user) {
        void consumeTicketIfPresent().then(() => render());
      }
      if (!clerk.user) return;
      if (
        !changes.enrollment &&
        !changes.enrollments &&
        !changes.status &&
        !changes.lastMessage &&
        !changes.consented
      ) {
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
