const icons = {
  dashboard: '<i data-lucide="layout-dashboard"></i>',
  products: '<i data-lucide="package"></i>',
  warranties: '<i data-lucide="shield-check"></i>',
  claims: '<i data-lucide="clipboard-list"></i>',
  documents: '<i data-lucide="folder-lock"></i>',
  ownership: '<i data-lucide="arrow-left-right"></i>',
  insights: '<i data-lucide="chart-no-axes-combined"></i>',
  notifications: '<i data-lucide="bell"></i>',
  settings: '<i data-lucide="settings-2"></i>',
  plus: '<i data-lucide="plus"></i>',
  chevron: '<i data-lucide="chevron-right"></i>',
  close: '<i data-lucide="x"></i>',
};

const SIDEBAR_STORAGE_KEY = "proofpath_sidebar_collapsed";

const navigationGroups = [
  {
    label: "WORKSPACE",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: "dashboard" },
      { label: "My Products", path: "/products", icon: "products" },
      { label: "Warranties", path: "/warranties", icon: "warranties" },
      { label: "Claims", path: "/claims", icon: "claims" },
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      { label: "Documents Vault", path: "/documents", icon: "documents" },
      { label: "Ownership Transfer", path: "/ownership", icon: "ownership" },
      { label: "Insights", path: "/analytics", icon: "insights" },
      { label: "Notifications", path: "/notifications", icon: "notifications" },
    ],
  },
  {
    label: "PREFERENCES",
    items: [{ label: "Settings", path: "/settings", icon: "settings" }],
  },
];

let previousFocusElement = null;

const getSavedSidebarState = () => {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

const saveSidebarState = (isCollapsed) => {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isCollapsed));
  } catch {
    // Sidebar continues working even if storage is unavailable.
  }
};

const getCurrentPath = () => {
  const hash = window.location.hash;

  if (!hash || hash === "#") return "/dashboard";

  return hash.slice(1).split("?")[0].replace(/\/+$/, "") || "/";
};

const isNavigationItemActive = (itemPath, currentPath) => {
  if (itemPath === "/dashboard") {
    return currentPath === "/dashboard";
  }

  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
};

const renderNavigationItem = (item, currentPath) => {
  const isActive = isNavigationItemActive(item.path, currentPath);

  return `
    <a
      href="#${item.path}"
      class="app-sidebar-link ${isActive ? "is-active" : ""}"
      data-sidebar-link
      data-tooltip="${item.label}"
      ${isActive ? 'aria-current="page"' : ""}
    >
      <span class="app-sidebar-link-icon">
        ${icons[item.icon]}
      </span>

      <span class="app-sidebar-link-label">
        ${item.label}
      </span>

      <span class="app-sidebar-active-indicator"></span>
    </a>
  `;
};

export function renderSidebar() {
  const currentPath = getCurrentPath();
  const isMobile = window.matchMedia("(max-width: 900px)").matches;

  // Restore saved desktop preference.
  const isCollapsed = getSavedSidebarState() && !isMobile;

  return `
    <aside
      class="app-sidebar ${isCollapsed ? "is-collapsed" : ""}"
      id="app-sidebar"
      aria-label="Main navigation"
    >
      <div class="app-sidebar-top">

        <a
          href="#/dashboard"
          class="app-sidebar-brand"
          aria-label="ProofPath dashboard"
        >
          <span class="app-sidebar-brand-symbol">
            ${icons.warranties}
          </span>

          <span class="app-sidebar-brand-name">
            ProofPath<span>.</span>
          </span>
        </a>

        <button
          type="button"
          class="app-sidebar-close"
          id="sidebar-mobile-close"
          aria-label="Close navigation"
        >
          ${icons.close}
        </button>

        <button
          type="button"
          class="app-sidebar-collapse"
          id="sidebar-collapse"
          aria-label="${isCollapsed ? "Expand sidebar" : "Collapse sidebar"}"
          aria-pressed="${isCollapsed}"
        >
          ${icons.chevron}
        </button>

      </div>

      <div class="app-sidebar-create">
        <a
          href="#/products/new"
          class="app-sidebar-create-button"
          data-sidebar-link
        >
          <span class="app-sidebar-create-icon">
            ${icons.plus}
          </span>

          <span class="app-sidebar-link-label">
            Add product
          </span>
        </a>
      </div>

      <nav
        class="app-sidebar-navigation"
        aria-label="Workspace navigation"
      >
        ${navigationGroups
          .map(
            (group) => `
              <div class="app-sidebar-group">

                <span class="app-sidebar-group-label">
                  ${group.label}
                </span>

                <div class="app-sidebar-group-items">
                  ${group.items
                    .map((item) => renderNavigationItem(item, currentPath))
                    .join("")}
                </div>

              </div>
            `,
          )
          .join("")}
      </nav>

      <div class="app-sidebar-bottom">

        <div class="app-sidebar-help">
          <span class="app-sidebar-help-icon">?</span>

          <div class="app-sidebar-help-content">
            <strong>Need help?</strong>
            <span>Explore ProofPath</span>
          </div>
        </div>

        <button
          type="button"
          class="app-sidebar-user"
          aria-label="Open account menu"
        >
          <span class="app-sidebar-avatar">U</span>

          <span class="app-sidebar-user-details">
            <strong>My Account</strong>
            <small>Personal workspace</small>
          </span>
        </button>

      </div>
    </aside>

    <button
      type="button"
      class="app-sidebar-backdrop"
      id="sidebar-backdrop"
      aria-label="Close navigation"
      tabindex="-1"
      hidden
    ></button>
  `;
}

export function initializeSidebar() {
  const sidebar = document.querySelector("#app-sidebar");
  const collapseButton = document.querySelector("#sidebar-collapse");
  const mobileCloseButton = document.querySelector("#sidebar-mobile-close");
  const backdrop = document.querySelector("#sidebar-backdrop");

  if (!sidebar || !backdrop) {
    return;
  }

  // Initialize Lucide icons after sidebar HTML is in the DOM.
  if (window.lucide) {
    window.lucide.createIcons();
  }

  const controller = new AbortController();
  const { signal } = controller;

  const isMobile = () => window.matchMedia("(max-width: 900px)").matches;

  const getFocusableElements = () => {
    return [
      ...sidebar.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => !element.hidden && !element.inert);
  };

  const closeMobileSidebar = ({ restoreFocus = false } = {}) => {
    sidebar.classList.remove("is-mobile-open");
    backdrop.hidden = true;

    document.body.classList.remove("sidebar-open");

    sidebar.inert = isMobile();

    if (restoreFocus && previousFocusElement?.isConnected) {
      previousFocusElement.focus();
    }

    previousFocusElement = null;
  };

  const openSidebar = () => {
    if (!isMobile()) return;

    previousFocusElement = document.activeElement;

    sidebar.inert = false;
    sidebar.classList.add("is-mobile-open");

    backdrop.hidden = false;

    document.body.classList.add("sidebar-open");

    mobileCloseButton?.focus();
  };

  const handleSidebarClick = (event) => {
    const link = event.target.closest("[data-sidebar-link]");

    if (!link) return;

    if (isMobile()) {
      closeMobileSidebar();
    }
  };

  const handleKeydown = (event) => {
    if (!sidebar.classList.contains("is-mobile-open")) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();

      closeMobileSidebar({
        restoreFocus: true,
      });

      return;
    }

    if (event.key !== "Tab") return;

    const focusableElements = getFocusableElements();

    if (focusableElements.length === 0) {
      event.preventDefault();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  const handleResize = () => {
    if (!isMobile()) {
      closeMobileSidebar();

      sidebar.inert = false;

      // Restore saved desktop preference.
      const isCollapsed = getSavedSidebarState();

      sidebar.classList.toggle("is-collapsed", isCollapsed);

      collapseButton?.setAttribute("aria-pressed", String(isCollapsed));

      collapseButton?.setAttribute(
        "aria-label",
        isCollapsed ? "Expand sidebar" : "Collapse sidebar",
      );
    } else {
      // Preserve desktop preference in localStorage.
      sidebar.classList.remove("is-collapsed");

      sidebar.inert = !sidebar.classList.contains("is-mobile-open");
    }
  };

  collapseButton?.addEventListener(
    "click",
    () => {
      if (isMobile()) return;

      const isCollapsed = sidebar.classList.toggle("is-collapsed");

      // Persist sidebar preference.
      saveSidebarState(isCollapsed);

      collapseButton.setAttribute("aria-pressed", String(isCollapsed));

      collapseButton.setAttribute(
        "aria-label",
        isCollapsed ? "Expand sidebar" : "Collapse sidebar",
      );
    },
    { signal },
  );

  mobileCloseButton?.addEventListener(
    "click",
    () =>
      closeMobileSidebar({
        restoreFocus: true,
      }),
    { signal },
  );

  backdrop.addEventListener(
    "click",
    () =>
      closeMobileSidebar({
        restoreFocus: true,
      }),
    { signal },
  );

  sidebar.addEventListener("click", handleSidebarClick, { signal });

  document.addEventListener("keydown", handleKeydown, { signal });

  window.addEventListener("resize", handleResize, { signal });

  // Apply correct desktop/mobile state.
  handleResize();

  return () => {
    controller.abort();

    closeMobileSidebar();

    sidebar.inert = false;

  };
}

export function openMobileSidebar() {
  const sidebar = document.querySelector("#app-sidebar");
  const backdrop = document.querySelector("#sidebar-backdrop");
  const closeButton = document.querySelector("#sidebar-mobile-close");

  if (!sidebar || !backdrop) return;

  if (!window.matchMedia("(max-width: 900px)").matches) {
    return;
  }

  previousFocusElement = document.activeElement;

  sidebar.inert = false;
  sidebar.classList.add("is-mobile-open");

  backdrop.hidden = false;

  document.body.classList.add("sidebar-open");

  closeButton?.focus();
}
