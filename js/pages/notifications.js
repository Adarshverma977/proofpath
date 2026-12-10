import { renderSidebar, initializeSidebar } from "../components/sidebar.js";
import { renderHeader, initializeHeader } from "../components/header.js";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearNotifications,
} from "../modules/notifications.js";
import { subscribeToStorage, STORAGE_KEYS } from "../storage/localStorage.js";

const notificationIcons = {
  WARRANTY_EXPIRING: "clock",
  WARRANTY_EXPIRED: "alert-circle",
  SERVICE_UPDATE: "wrench",
  OWNERSHIP_APPROVED: "check-circle",
  OWNERSHIP_REJECTED: "x-circle",
  OWNERSHIP_CANCELLED: "x-circle",
  OWNERSHIP_COMPLETED: "check-circle",
  DOCUMENT_UPDATE: "file-text",
  SYSTEM: "bell",
};

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });

const formatDate = (dateValue) => {
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const formatRelativeDate = (dateValue) => {
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  const difference = Date.now() - date.getTime();
  const minutes = Math.floor(difference / 60000);
  const hours = Math.floor(difference / 3600000);
  const days = Math.floor(difference / 86400000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;

  return formatDate(dateValue);
};

const getIcon = (name, size = 20) => {
  const paths = {
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    "alert-circle":
      '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    wrench:
      '<path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2z"/>',
    "check-circle":
      '<circle cx="12" cy="12" r="10"/><path d="m8 12 2.5 2.5L16 9"/>',
    "x-circle":
      '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    "file-text":
      '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
    "check-check": '<path d="m18 6-7 7-3-3"/><path d="m22 10-7.5 7.5L13 16"/>',
    trash:
      '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/>',
    inbox: '<path d="M4 4h16l2 11v5H2v-5z"/><path d="M2 15h6l2 3h4l2-3h6"/>',
    "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  };

  return `
    <svg
      width="${size}"
      height="${size}"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      ${paths[name] || paths.bell}
    </svg>
  `;
};

const getNotificationLabel = (type) => {
  const labels = {
    WARRANTY_EXPIRING: "Warranty reminder",
    WARRANTY_EXPIRED: "Warranty expired",
    SERVICE_UPDATE: "Service update",
    OWNERSHIP_APPROVED: "Ownership approved",
    OWNERSHIP_REJECTED: "Ownership rejected",
    OWNERSHIP_CANCELLED: "Ownership cancelled",
    OWNERSHIP_COMPLETED: "Ownership completed",
    DOCUMENT_UPDATE: "Document update",
    SYSTEM: "System notification",
  };

  return labels[type] || "Notification";
};

const getNotificationIcon = (type) => notificationIcons[type] || "bell";

let activeFilter = "all";
let searchQuery = "";
let pageController = null;
let unsubscribeStorage = null;

const getFilteredNotifications = () => {
  const notifications = getNotifications();

  return notifications.filter((notification) => {
    const matchesFilter =
      activeFilter === "all" ||
      (activeFilter === "unread" && !notification.isRead) ||
      (activeFilter === "read" && notification.isRead);

    const searchableText = [
      notification.title,
      notification.message,
      getNotificationLabel(notification.type),
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = searchableText.includes(searchQuery.toLowerCase());

    return matchesFilter && matchesSearch;
  });
};

const renderNotificationCard = (notification) => {
  const icon = getNotificationIcon(notification.type);
  const label = getNotificationLabel(notification.type);
  const isUnread = !notification.isRead;

  return `
    <article
      class="notification-card ${isUnread ? "is-unread" : "is-read"}"
      data-notification-id="${escapeHTML(notification.id)}"
    >
      <div class="notification-card-icon is-${escapeHTML(notification.type.toLowerCase().replaceAll("_", "-"))}">
        ${getIcon(icon, 21)}
      </div>

      <div class="notification-card-content">
        <div class="notification-card-top">
          <div class="notification-card-heading">
            <span class="notification-type">${escapeHTML(label)}</span>
            ${isUnread ? '<span class="notification-unread-indicator">New</span>' : ""}
          </div>

          <time datetime="${escapeHTML(notification.createdAt)}">
            ${escapeHTML(formatRelativeDate(notification.createdAt))}
          </time>
        </div>

        <h3>${escapeHTML(notification.title)}</h3>
        <p>${escapeHTML(notification.message)}</p>

        <div class="notification-card-footer">
          <span class="notification-full-date">
            ${escapeHTML(formatDate(notification.createdAt))}
          </span>

          <div class="notification-actions">
            ${
              isUnread
                ? `
                  <button
                    class="notification-action-button"
                    type="button"
                    data-action="mark-read"
                    data-id="${escapeHTML(notification.id)}"
                  >
                    ${getIcon("check-check", 15)}
                    Mark as read
                  </button>
                `
                : ""
            }

            <button
              class="notification-action-button is-danger"
              type="button"
              data-action="delete"
              data-id="${escapeHTML(notification.id)}"
              aria-label="Delete notification"
            >
              ${getIcon("trash", 15)}
              Delete
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
};

const renderEmptyState = () => {
  const hasSearch = searchQuery.trim().length > 0;

  let title = "You're all caught up";
  let description =
    "Important updates about your products, warranties and ownership will appear here.";

  if (hasSearch) {
    title = "No matching notifications";
    description =
      "Try a different search term to find what you're looking for.";
  } else if (activeFilter === "unread") {
    title = "No unread notifications";
    description =
      "You've read all your notifications. You're completely up to date.";
  } else if (activeFilter === "read") {
    title = "No read notifications";
    description = "Notifications you have read will appear here.";
  }

  return `
    <div class="notification-empty-state">
      <div class="notification-empty-icon">
        ${getIcon("inbox", 30)}
      </div>
      <h3>${title}</h3>
      <p>${description}</p>
      ${
        hasSearch
          ? `
            <button class="btn btn-secondary" type="button" data-action="clear-search">
              Clear search
            </button>
          `
          : ""
      }
    </div>
  `;
};

const renderNotificationList = () => {
  const notifications = getFilteredNotifications();

  if (!notifications.length) {
    return renderEmptyState();
  }

  return `
    <div class="notifications-list">
      ${notifications.map(renderNotificationCard).join("")}
    </div>
  `;
};

const renderNotificationsContent = () => {
  const unreadCount = getUnreadNotificationCount();
  const allNotifications = getNotifications();
  const readCount = allNotifications.length - unreadCount;
  const filteredNotifications = getFilteredNotifications();

  return `
    <header class="notifications-heading">
      <div>
        <span class="notification-eyebrow">Stay informed</span>
        <h1>Notifications</h1>
        <p>Keep track of important updates and activity across your ProofPath account.</p>
      </div>

      <div class="notifications-heading-actions">
        <button
          class="btn btn-secondary"
          type="button"
          data-action="mark-all"
          ${unreadCount === 0 ? "disabled" : ""}
        >
          ${getIcon("check-check", 17)}
          Mark all as read
        </button>

        <button
          class="btn btn-danger"
          type="button"
          data-action="clear-all"
          ${allNotifications.length === 0 ? "disabled" : ""}
        >
          ${getIcon("trash", 16)}
          Clear all
        </button>
      </div>
    </header>

    <section class="notification-stats" aria-label="Notification summary">
      <article class="notification-stat-card">
        <div class="notification-stat-icon is-total">${getIcon("bell", 21)}</div>
        <div>
          <span>Total notifications</span>
          <strong>${allNotifications.length}</strong>
        </div>
      </article>

      <article class="notification-stat-card">
        <div class="notification-stat-icon is-unread">${getIcon("inbox", 21)}</div>
        <div>
          <span>Unread</span>
          <strong>${unreadCount}</strong>
        </div>
      </article>

      <article class="notification-stat-card">
        <div class="notification-stat-icon is-read">${getIcon("check-circle", 21)}</div>
        <div>
          <span>Read</span>
          <strong>${readCount}</strong>
        </div>
      </article>
    </section>

    <section class="notifications-toolbar">
      <div class="notifications-search">
        ${getIcon("search", 18)}
        <input
          type="search"
          id="notification-search"
          placeholder="Search notifications..."
          value="${escapeHTML(searchQuery)}"
          aria-label="Search notifications"
        />
      </div>

      <div class="notification-filter-tabs" role="tablist" aria-label="Filter notifications">
        <button
          type="button"
          class="notification-filter-tab ${activeFilter === "all" ? "is-active" : ""}"
          data-filter="all"
          role="tab"
          aria-selected="${activeFilter === "all"}"
        >
          All
          <span>${allNotifications.length}</span>
        </button>

        <button
          type="button"
          class="notification-filter-tab ${activeFilter === "unread" ? "is-active" : ""}"
          data-filter="unread"
          role="tab"
          aria-selected="${activeFilter === "unread"}"
        >
          Unread
          <span>${unreadCount}</span>
        </button>

        <button
          type="button"
          class="notification-filter-tab ${activeFilter === "read" ? "is-active" : ""}"
          data-filter="read"
          role="tab"
          aria-selected="${activeFilter === "read"}"
        >
          Read
          <span>${readCount}</span>
        </button>
      </div>
    </section>

    <section class="notifications-results">
      <div class="notifications-results-header">
        <div>
          <h2>
            ${
              activeFilter === "unread"
                ? "Unread notifications"
                : activeFilter === "read"
                  ? "Read notifications"
                  : "All notifications"
            }
          </h2>
          <p>${filteredNotifications.length} notification${filteredNotifications.length === 1 ? "" : "s"} found</p>
        </div>
      </div>

      <div id="notifications-list-container">
        ${renderNotificationList()}
      </div>
    </section>

    <div class="notifications-feedback" id="notifications-feedback" aria-live="polite"></div>
  `;
};

export const renderNotificationsPage = () => `
  <div class="app-shell">
    ${renderSidebar()}
    <div class="app-main">
      ${renderHeader()}
      <main class="app-content notifications-content" id="app-page-content">
        <section class="notifications-page">
          ${renderNotificationsContent()}
        </section>
      </main>
    </div>
  </div>
`;

const showFeedback = (message, isError = false) => {
  const container = document.getElementById("notifications-feedback");

  if (!container) return;

  container.innerHTML = `
    <div class="notification-feedback-message ${isError ? "is-error" : ""}">
      ${escapeHTML(message)}
    </div>
  `;

  window.clearTimeout(showFeedback.timeout);

  showFeedback.timeout = window.setTimeout(() => {
    const currentContainer = document.getElementById("notifications-feedback");

    if (currentContainer) {
      currentContainer.innerHTML = "";
    }
  }, 3000);
};

const refreshNotifications = () => {
  const page = document.querySelector(".notifications-page");

  if (!page) return;

  const currentSearch = document.getElementById("notification-search");
  const searchPosition = currentSearch?.selectionStart ?? searchQuery.length;
  const shouldRestoreFocus = document.activeElement === currentSearch;

  page.innerHTML = renderNotificationsContent();

  const updatedSearch = document.getElementById("notification-search");

  if (shouldRestoreFocus && updatedSearch) {
    updatedSearch.focus();
    updatedSearch.setSelectionRange(searchPosition, searchPosition);
  }
};

const initializeNotificationInteractions = () => {
  pageController = new AbortController();

  const { signal } = pageController;
  const page = document.querySelector(".notifications-page");

  if (!page) return;

  page.addEventListener(
    "input",
    (event) => {
      if (event.target.id !== "notification-search") return;

      searchQuery = event.target.value;

      const listContainer = document.getElementById(
        "notifications-list-container",
      );

      const resultsHeader = document.querySelector(
        ".notifications-results-header p",
      );

      if (listContainer) {
        listContainer.innerHTML = renderNotificationList();
      }

      if (resultsHeader) {
        const count = getFilteredNotifications().length;

        resultsHeader.textContent = `${count} notification${count === 1 ? "" : "s"} found`;
      }
    },
    { signal },
  );

  page.addEventListener(
    "click",
    (event) => {
      const filterButton = event.target.closest("[data-filter]");

      if (filterButton) {
        activeFilter = filterButton.dataset.filter;
        refreshNotifications();
        return;
      }

      const actionButton = event.target.closest("[data-action]");

      if (!actionButton) return;

      const { action, id } = actionButton.dataset;

      if (action === "mark-read") {
        const success = markNotificationAsRead(id);

        if (success) {
          refreshNotifications();
          showFeedback("Notification marked as read.");
        }

        return;
      }

      if (action === "delete") {
        const success = deleteNotification(id);

        if (success) {
          refreshNotifications();
          showFeedback("Notification deleted.");
        }

        return;
      }

      if (action === "mark-all") {
        const success = markAllNotificationsAsRead();

        if (success) {
          refreshNotifications();
          showFeedback("All notifications marked as read.");
        }

        return;
      }

      if (action === "clear-all") {
        const confirmed = window.confirm(
          "Are you sure you want to permanently delete all your notifications?",
        );

        if (!confirmed) return;

        const success = clearNotifications();

        refreshNotifications();

        if (success) {
          showFeedback("All notifications cleared.");
        }

        return;
      }

      if (action === "clear-search") {
        searchQuery = "";
        refreshNotifications();
      }
    },
    { signal },
  );
};

export const initializeNotificationsPage = () => {
  activeFilter = "all";
  searchQuery = "";

  const cleanupSidebar = initializeSidebar();
  const cleanupHeader = initializeHeader();

  initializeNotificationInteractions();

  unsubscribeStorage = subscribeToStorage((event) => {
    if (
      event.key === STORAGE_KEYS.NOTIFICATIONS ||
      event.key === "*" ||
      event.key === "notifications"
    ) {
      refreshNotifications();
    }
  });

  return () => {
    pageController?.abort();
    pageController = null;

    unsubscribeStorage?.();
    unsubscribeStorage = null;

    cleanupSidebar?.();
    cleanupHeader?.();

    window.clearTimeout(showFeedback.timeout);
  };
};
