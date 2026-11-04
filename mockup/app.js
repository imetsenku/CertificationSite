const screens = ["landing", "signin", "classes", "roster", "student"];
const appScreens = new Set(["classes", "roster", "student"]);

const icon = {
  inbox: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2.5 9.5h2.2l.8 1.5h4l.8-1.5h2.2v4h-10v-4z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M2.5 9.5L4 3.5h8l1.5 6" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
  layers: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2.5 13.5 6 8 9.5 2.5 6 8 2.5z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M3 9.2 8 12.5l5-3.3" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
  users: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="6" cy="6" r="2.2" stroke="currentColor" stroke-width="1.3"/><path d="M2.8 12.2c.5-1.7 1.8-2.7 3.2-2.7s2.7 1 3.2 2.7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="11" cy="6.2" r="1.6" stroke="currentColor" stroke-width="1.3"/><path d="M10.2 12.2c.3-1.1 1.1-1.8 2-1.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  flag: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 13.5V3.5h8l-1.8 2.6L12 8.7H4" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
};

function sidebarHtml(active) {
  return `
    <a class="workspace" href="#/classes">
      <span class="mark" aria-hidden="true">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M2 9.5L6 2.5L10 9.5" stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
      <span>College of IT<small>Prof. Reyes</small></span>
    </a>
    <a class="nav-item ${active === "classes" ? "is-active" : ""}" href="#/classes">${icon.layers} Classes</a>
    <a class="nav-item ${active === "roster" ? "is-active" : ""}" href="#/roster">${icon.users} Roster<span class="count">8</span></a>
    <a class="nav-item ${active === "student" ? "is-active" : ""}" href="#/student">${icon.flag} Flags<span class="count">2</span></a>
    <div class="nav-label">Live</div>
    <a class="nav-item" href="#/roster">${icon.inbox} Tracking now<span class="count">3</span></a>
  `;
}

function routeFromHash() {
  const raw = (location.hash || "#/").replace(/^#\/?/, "");
  const name = raw.split("/")[0];
  return screens.includes(name) && name ? name : "landing";
}

function show(name) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("is-active", el.dataset.screen === name);
  });
  if (appScreens.has(name)) {
    document.querySelectorAll(".sidebar").forEach((el) => {
      el.innerHTML = sidebarHtml(name);
    });
  }
  window.scrollTo(0, 0);
}

function parseCourseId(url) {
  try {
    const id = new URL(url).searchParams.get("id");
    return id ? `course id · ${id}` : "no id= in this URL — time would not credit";
  } catch {
    return "paste a full NetAcad launch URL";
  }
}

const modal = document.getElementById("modal");
const urlField = document.getElementById("class-url");
const idPreview = document.getElementById("id-preview");

function openModal() {
  modal.classList.add("is-open");
  document.getElementById("class-name").focus();
}

function closeModal() {
  modal.classList.remove("is-open");
}

window.addEventListener("hashchange", () => show(routeFromHash()));
show(routeFromHash());

document.getElementById("signin-form").addEventListener("submit", (event) => {
  event.preventDefault();
  location.hash = "#/classes";
});

document.body.addEventListener("click", (event) => {
  const goto = event.target.closest("[data-goto]");
  if (goto) {
    event.preventDefault();
    location.hash = `#/${goto.dataset.goto}`;
  }
  if (event.target.closest("[data-open-modal]")) {
    event.preventDefault();
    openModal();
  }
  if (event.target.closest("[data-close-modal]") || event.target === modal) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});

urlField.addEventListener("input", () => {
  idPreview.textContent = parseCourseId(urlField.value);
});

document.getElementById("create-class").addEventListener("submit", (event) => {
  event.preventDefault();
  closeModal();
  location.hash = "#/roster";
});
