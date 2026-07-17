const tagOptions = ["Apps", "Drinks", "Brunch", "Dessert", "Dine-in", "Takeout"];
const storageKey = "dealday-items";
const todayName = new Date().toLocaleDateString("en-US", { weekday: "long" });
const weekDays = ["All", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const defaultDeals = [
  {
    restaurant: "Moe's Tacos",
    day: "Thursday",
    dealType: "50% off",
    tags: ["Apps", "Takeout"],
    limitedTime: true,
    takeout: true,
    notes: "Great for group lunch"
  },
  {
    restaurant: "Brew House",
    day: "Friday",
    dealType: "Happy hour special",
    tags: ["Drinks", "Dine-in"],
    limitedTime: false,
    takeout: false,
    notes: "Starts at 5 PM"
  }
];

let idCounter = 0;

function makeId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  idCounter += 1;
  return `deal-${Date.now()}-${idCounter}`;
}

function ensureDealShape(deal) {
  return {
    id: deal.id || makeId(),
    createdAt: deal.createdAt || new Date().toISOString(),
    favorite: Boolean(deal.favorite),
    restaurant: deal.restaurant || "",
    day: deal.day || "Monday",
    dealType: deal.dealType || "",
    tags: Array.isArray(deal.tags) ? deal.tags : [],
    limitedTime: Boolean(deal.limitedTime),
    takeout: Boolean(deal.takeout),
    notes: deal.notes || ""
  };
}

let savedDeals = loadDeals();
let editingId = null;

const tagPicker = document.getElementById("tag-picker");
const dealForm = document.getElementById("deal-form");
const dealsList = document.getElementById("deals-list");
const todayPill = document.getElementById("today-pill");
const todayDealsContainer = document.getElementById("today-deals");
const favoritesSection = document.getElementById("favorites-section");
const favoriteDealsContainer = document.getElementById("favorite-deals");
const overviewDay = document.getElementById("overview-day");
const overviewCount = document.getElementById("overview-count");
const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const views = Array.from(document.querySelectorAll(".view"));
const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const dayFilter = document.getElementById("day-filter");
const submitButton = dealForm.querySelector("button[type='submit']");
let activeView = "home";
let activeDayFilter = "All";

function loadDeals() {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return defaultDeals.map(ensureDealShape);
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaultDeals.map(ensureDealShape);
    return parsed.map(ensureDealShape);
  } catch {
    return defaultDeals.map(ensureDealShape);
  }
}

function saveDeals() {
  localStorage.setItem(storageKey, JSON.stringify(savedDeals));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildTagPicker() {
  tagPicker.innerHTML = "";
  tagOptions.forEach((tag) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = tag;
    button.addEventListener("click", () => {
      button.classList.toggle("active");
    });
    tagPicker.appendChild(button);
  });
}

function setSelectedTags(tags) {
  const wanted = new Set(tags || []);
  tagPicker.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("active", wanted.has(chip.textContent));
  });
}

function getSelectedTags() {
  return Array.from(tagPicker.querySelectorAll(".chip.active")).map((chip) => chip.textContent);
}

function buildDayFilter() {
  dayFilter.innerHTML = "";
  weekDays.forEach((day) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `day-chip${day === activeDayFilter ? " active" : ""}`;
    button.textContent = day;
    button.addEventListener("click", () => {
      activeDayFilter = day;
      buildDayFilter();
      renderDeals();
    });
    dayFilter.appendChild(button);
  });
}

function getFilteredDeals() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = savedDeals.filter((deal) => {
    const matchesDay = activeDayFilter === "All" || deal.day === activeDayFilter;
    const haystack = `${deal.restaurant} ${deal.dealType} ${deal.tags.join(" ")} ${deal.notes}`.toLowerCase();
    const matchesSearch = !query || haystack.includes(query);
    return matchesDay && matchesSearch;
  });

  const dayOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const sortValue = sortSelect.value;

  return filtered.sort((a, b) => {
    if (sortValue === "restaurant") {
      return a.restaurant.localeCompare(b.restaurant);
    }
    if (sortValue === "day") {
      return dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day);
    }
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });
}

function badgeRow(deal, { includeToday = false } = {}) {
  const badges = [];
  if (deal.dealType) {
    badges.push(`<span class="badge badge-deal">${escapeHtml(deal.dealType)}</span>`);
  }
  if (includeToday && deal.day === todayName) {
    badges.push(`<span class="badge badge-today">Today</span>`);
  }
  if (deal.limitedTime) {
    badges.push(`<span class="badge badge-limited">Limited time</span>`);
  }
  badges.push(
    `<span class="badge badge-neutral">${deal.takeout ? "Takeout" : "Dine-in"}</span>`
  );
  deal.tags.forEach((tag) => {
    badges.push(`<span class="badge badge-tag">${escapeHtml(tag)}</span>`);
  });
  return `<div class="badge-row">${badges.join("")}</div>`;
}

function starButton(deal) {
  const active = deal.favorite ? " active" : "";
  const label = deal.favorite ? "Remove from favorites" : "Add to favorites";
  return `<button type="button" class="star-btn${active}" data-action="favorite" data-id="${escapeHtml(
    deal.id
  )}" aria-pressed="${deal.favorite}" aria-label="${label}" title="${label}">${
    deal.favorite ? "★" : "☆"
  }</button>`;
}

function renderTodayDeals() {
  todayPill.textContent = `Today • ${todayName}`;

  const todaysDeals = savedDeals.filter((deal) => deal.day === todayName).slice(0, 2);

  if (!todaysDeals.length) {
    todayDealsContainer.innerHTML =
      '<div class="today-deal-card"><strong>No deals saved for today yet</strong><div class="deal-meta">Add one from the form below and it will show up here.</div></div>';
    return;
  }

  todayDealsContainer.innerHTML = todaysDeals
    .map(
      (deal) => `
        <div class="today-deal-card">
          <div class="card-head">
            <strong>${escapeHtml(deal.restaurant)}</strong>
            ${starButton(deal)}
          </div>
          ${badgeRow(deal)}
        </div>
      `
    )
    .join("");
}

function renderFavorites() {
  const favorites = savedDeals.filter((deal) => deal.favorite);

  if (!favorites.length) {
    favoritesSection.hidden = true;
    favoriteDealsContainer.innerHTML = "";
    return;
  }

  favoritesSection.hidden = false;
  favoriteDealsContainer.innerHTML = favorites
    .map(
      (deal) => `
        <div class="today-deal-card">
          <div class="card-head">
            <strong>${escapeHtml(deal.restaurant)}</strong>
            ${starButton(deal)}
          </div>
          <div class="deal-meta">${escapeHtml(deal.day)}</div>
          ${badgeRow(deal, { includeToday: true })}
        </div>
      `
    )
    .join("");
}

function renderDeals() {
  const visibleDeals = getFilteredDeals();

  if (!visibleDeals.length) {
    dealsList.innerHTML = '<p class="empty-state">No deals match your current filters.</p>';
    return;
  }

  dealsList.innerHTML = visibleDeals
    .map(
      (deal, index) => `
        <article class="deal-item" style="animation-delay: ${index * 40}ms">
          <div class="card-head">
            <strong>${escapeHtml(deal.restaurant)}</strong>
            ${starButton(deal)}
          </div>
          <div class="deal-meta">${escapeHtml(deal.day)}</div>
          ${badgeRow(deal, { includeToday: true })}
          ${deal.notes ? `<div class="deal-meta">Note: ${escapeHtml(deal.notes)}</div>` : ""}
          <div class="card-actions">
            <button type="button" class="ghost-btn" data-action="edit" data-id="${escapeHtml(deal.id)}">Edit</button>
            <button type="button" class="ghost-btn danger" data-action="delete" data-id="${escapeHtml(deal.id)}">Delete</button>
          </div>
        </article>
      `
    )
    .join("");
}

function renderAll() {
  updateOverview();
  renderFavorites();
  renderTodayDeals();
  renderDeals();
}

function updateOverview() {
  overviewDay.textContent = todayName;
  overviewCount.textContent = savedDeals.length;
}

function setActiveView(viewName) {
  activeView = viewName;
  tabButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewName);
  });
  views.forEach((view) => {
    view.classList.toggle("active", view.id === `${viewName}-view`);
  });
}

function resetForm() {
  dealForm.reset();
  editingId = null;
  submitButton.textContent = "Save deal";
  tagPicker.querySelectorAll(".chip").forEach((chip) => chip.classList.remove("active"));
}

function startEdit(id) {
  const deal = savedDeals.find((item) => item.id === id);
  if (!deal) return;
  editingId = id;
  document.getElementById("restaurant").value = deal.restaurant;
  document.getElementById("day").value = deal.day;
  document.getElementById("deal-type").value = deal.dealType;
  document.getElementById("limited-time").checked = deal.limitedTime;
  document.getElementById("takeout").checked = deal.takeout;
  document.getElementById("notes").value = deal.notes;
  setSelectedTags(deal.tags);
  submitButton.textContent = "Update deal";
  setActiveView("add");
}

function deleteDeal(id) {
  savedDeals = savedDeals.filter((deal) => deal.id !== id);
  if (editingId === id) resetForm();
  saveDeals();
  renderAll();
}

function toggleFavorite(id) {
  const deal = savedDeals.find((item) => item.id === id);
  if (!deal) return;
  deal.favorite = !deal.favorite;
  saveDeals();
  renderAll();
}

dealForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const details = {
    restaurant: document.getElementById("restaurant").value.trim(),
    day: document.getElementById("day").value,
    dealType: document.getElementById("deal-type").value,
    tags: getSelectedTags(),
    limitedTime: document.getElementById("limited-time").checked,
    takeout: document.getElementById("takeout").checked,
    notes: document.getElementById("notes").value.trim()
  };

  if (!details.restaurant) return;

  if (editingId) {
    const deal = savedDeals.find((item) => item.id === editingId);
    if (deal) Object.assign(deal, details);
  } else {
    savedDeals.unshift(
      ensureDealShape({ ...details, id: makeId(), createdAt: new Date().toISOString(), favorite: false })
    );
  }

  saveDeals();
  renderAll();
  resetForm();
  setActiveView("archive");
});

dealsList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "edit") startEdit(id);
  else if (action === "delete") deleteDeal(id);
  else if (action === "favorite") toggleFavorite(id);
});

[todayDealsContainer, favoriteDealsContainer].forEach((container) => {
  container.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action='favorite']");
    if (!button) return;
    toggleFavorite(button.dataset.id);
  });
});

tabButtons.forEach((button) => {
  button.addEventListener("click", () => setActiveView(button.dataset.view));
});

searchInput.addEventListener("input", renderDeals);
sortSelect.addEventListener("change", renderDeals);

buildTagPicker();
buildDayFilter();
renderAll();
