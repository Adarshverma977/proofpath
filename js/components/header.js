import { openMobileSidebar } from "./sidebar.js";
import { destroySession } from "../auth/sessionService.js";

const icons = {
  menu: '<i data-lucide="menu"></i>',
  search: '<i data-lucide="search"></i>',
  bell: '<i data-lucide="bell"></i>',
  sun: '<i data-lucide="sun"></i>',
  moon: '<i data-lucide="moon"></i>',
  chevron: '<i data-lucide="chevron-down"></i>',
  user: '<i data-lucide="user-round"></i>',
  settings: '<i data-lucide="settings"></i>',
  logout: '<i data-lucide="log-out"></i>',
};

const initializeLucideIcons = () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }
};

export function renderHeader() {
  return `
    <header class="app-header">

      <div class="app-header-left">

        <button
          type="button"
          class="app-header-menu"
          id="app-mobile-menu"
          aria-label="Open navigation"
          aria-controls="app-sidebar"
        >
          ${icons.menu}
        </button>

        <div class="app-header-search" role="search">

          <span class="app-header-search-icon">
            ${icons.search}
          </span>

          <input
            type="search"
            id="global-search"
            placeholder="Search products, documents..."
            aria-label="Search ProofPath"
            autocomplete="off"
          />

          <kbd>Ctrl K</kbd>

        </div>

      </div>

      <div class="app-header-actions">

        <button
          type="button"
          class="app-header-icon-button"
          id="app-theme-toggle"
          aria-label="Toggle theme"
          title="Toggle theme"
        >
          <span class="app-header-theme-icon"></span>
        </button>

        <a
          href="#/notifications"
          class="app-header-icon-button app-header-notification"
          aria-label="Notifications"
          title="Notifications"
        >
          ${icons.bell}

          <span
            class="app-header-notification-dot"
            aria-hidden="true"
          ></span>
        </a>

        <div class="app-header-profile-wrapper">

          <button
            type="button"
            class="app-header-profile"
            id="app-profile-toggle"
            aria-expanded="false"
            aria-haspopup="true"
            aria-controls="app-profile-menu"
          >

            <span class="app-header-avatar">U</span>

            <span class="app-header-profile-info">
              <strong>My Account</strong>
              <small>Personal</small>
            </span>

            <span class="app-header-profile-chevron">
              ${icons.chevron}
            </span>

          </button>

          <div
            class="app-header-profile-menu"
            id="app-profile-menu"
            hidden
          >

            <a href="#/profile">
              ${icons.user}
              <span>My Profile</span>
            </a>

            <a href="#/settings">
              ${icons.settings}
              <span>Settings</span>
            </a>

            <div class="app-header-profile-divider"></div>

            <button
              type="button"
              id="app-logout-button"
            >
              ${icons.logout}
              <span>Sign out</span>
            </button>

          </div>

        </div>

      </div>

    </header>
  `;
}

export function initializeHeader() {
  const header = document.querySelector(".app-header");

  if (!header) {
    return;
  }

  const mobileMenuButton = document.querySelector("#app-mobile-menu");

  const themeButton = document.querySelector("#app-theme-toggle");

  const themeIcon = document.querySelector(".app-header-theme-icon");

  const profileButton = document.querySelector("#app-profile-toggle");

  const profileMenu = document.querySelector("#app-profile-menu");

  const profileWrapper = document.querySelector(".app-header-profile-wrapper");

  const logoutButton = document.querySelector("#app-logout-button");

  const searchInput = document.querySelector("#global-search");

  const controller = new AbortController();
  const { signal } = controller;

  let previouslyFocusedElement = null;

  // Initialize all header Lucide icons.
  initializeLucideIcons();

  const updateThemeIcon = () => {
    if (!themeIcon) return;

    const isDark = document.documentElement.dataset.theme === "dark";

    themeIcon.innerHTML = isDark ? icons.sun : icons.moon;

    themeButton?.setAttribute(
      "aria-label",
      isDark ? "Switch to light theme" : "Switch to dark theme",
    );

    themeButton?.setAttribute(
      "title",
      isDark ? "Switch to light theme" : "Switch to dark theme",
    );

    // Convert dynamically inserted theme icon.
    initializeLucideIcons();
  };

  const closeProfileMenu = ({ restoreFocus = false } = {}) => {
    if (!profileMenu || !profileButton) return;

    const wasOpen = !profileMenu.hidden;

    profileMenu.hidden = true;

    profileButton.setAttribute("aria-expanded", "false");

    if (restoreFocus && wasOpen) {
      profileButton.focus();
    }

    previouslyFocusedElement = null;
  };

  const toggleProfileMenu = () => {
    if (!profileMenu || !profileButton) return;

    const isOpen = profileButton.getAttribute("aria-expanded") === "true";

    if (isOpen) {
      closeProfileMenu();
      return;
    }

    previouslyFocusedElement = document.activeElement;

    profileMenu.hidden = false;

    profileButton.setAttribute("aria-expanded", "true");
  };

  const handleDocumentClick = (event) => {
    if (!profileMenu || profileMenu.hidden) return;

    const clickedInsideProfile =
      event.target instanceof Element && profileWrapper?.contains(event.target);

    if (!clickedInsideProfile) {
      closeProfileMenu();
    }
  };

  const handleDocumentKeydown = (event) => {
    if (event.key === "Escape") {
      const profileIsOpen = profileMenu && !profileMenu.hidden;

      if (profileIsOpen) {
        event.preventDefault();

        closeProfileMenu({
          restoreFocus: true,
        });
      }
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();

      searchInput?.focus();
    }
  };

  const handleSearchKeydown = (event) => {
    if (event.key === "Escape" && searchInput) {
      searchInput.value = "";
      searchInput.blur();
    }
  };

  // Mobile sidebar.
  mobileMenuButton?.addEventListener("click", openMobileSidebar, { signal });

  // Theme toggle.
  themeButton?.addEventListener(
    "click",
    () => {
      const currentTheme = document.documentElement.dataset.theme || "light";

      const nextTheme = currentTheme === "dark" ? "light" : "dark";

      document.dispatchEvent(
        new CustomEvent("proofpath:theme-change", {
          detail: {
            theme: nextTheme,
          },
        }),
      );
    },
    { signal },
  );

  // Profile dropdown.
  profileButton?.addEventListener("click", toggleProfileMenu, { signal });

  document.addEventListener("click", handleDocumentClick, { signal });

  // Keyboard shortcuts.
  document.addEventListener("keydown", handleDocumentKeydown, { signal });

  // Theme updates.
  document.addEventListener("proofpath:theme-updated", updateThemeIcon, {
    signal,
  });

  // Search escape.
  searchInput?.addEventListener("keydown", handleSearchKeydown, { signal });

  // Logout.
  logoutButton?.addEventListener(
    "click",
    () => {
      destroySession();

      window.location.hash = "#/login";
    },
    { signal },
  );

  // Set initial theme icon.
  updateThemeIcon();

  return () => {
    controller.abort();

    closeProfileMenu();

    if (
      previouslyFocusedElement instanceof HTMLElement &&
      previouslyFocusedElement.isConnected
    ) {
      previouslyFocusedElement.blur();
    }
  };
}
