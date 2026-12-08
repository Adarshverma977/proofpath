import { renderSidebar, initializeSidebar } from "../components/sidebar.js";
import { renderHeader, initializeHeader } from "../components/header.js";

import { getCurrentUser } from "../auth/sessionService.js";
import { getProductStats } from "../modules/products.js";

import {
  getWarrantyStats,
  getExpiringWarranties,
} from "../modules/warranty.js";

import { getClaimStats } from "../modules/claims.js";
import { getServiceRecords } from "../modules/services.js";
import { getDocuments } from "../modules/documents.js";
import { getRecentActivities } from "../modules/activities.js";

/* =========================================================
   DASHBOARD ICONS
========================================================= */

const dashboardIcons = {
  package: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9"/></svg>`,

  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></svg>`,

  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,

  claims: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3h8l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3Z"/><path d="M16 3v5h5M8 13h8M8 17h5"/></svg>`,

  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>`,

  arrow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>`,

  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M15 3v5h5M8 13h8M8 17h8"/></svg>`,

  activity: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>`,

  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>`,
};

/* =========================================================
   HELPERS
========================================================= */

const escapeHTML = (value = "") => {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
};

const toArray = (value) => {
  return Array.isArray(value) ? value : [];
};

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const getGreeting = () => {
  const hour = new Date().getHours();

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";

  return "Good evening";
};

const getFormattedDate = () => {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
};

const formatDate = (value) => {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

const formatRelativeTime = (value) => {
  if (!value) return "Recently";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  const difference = Date.now() - date.getTime();

  if (difference < 0) return "Just now";

  const minutes = Math.floor(difference / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours} hr ago`;

  const days = Math.floor(hours / 24);

  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  return formatDate(date);
};

const getUserDisplayName = (user) => {
  return (
    user?.firstName ||
    user?.name ||
    user?.fullName ||
    user?.username ||
    user?.email?.split("@")[0] ||
    "there"
  );
};

/* =========================================================
   WARRANTY HELPERS
========================================================= */

const getWarrantyDaysRemaining = (warranty = {}) => {
  const rawEndDate = warranty.warrantyEndDate || warranty.endDate;

  if (!rawEndDate) return null;

  const endDate = new Date(rawEndDate);

  if (Number.isNaN(endDate.getTime())) {
    return null;
  }

  const today = new Date();

  today.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);

  return Math.ceil((endDate.getTime() - today.getTime()) / 86400000);
};

const getWarrantyProgress = (warranty = {}) => {
  const start = new Date(
    warranty.warrantyStartDate || warranty.startDate || warranty.purchaseDate,
  );

  const end = new Date(warranty.warrantyEndDate || warranty.endDate);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    return 0;
  }

  const totalDuration = end.getTime() - start.getTime();
  const elapsedDuration = Date.now() - start.getTime();

  return Math.min(
    100,
    Math.max(0, Math.round((elapsedDuration / totalDuration) * 100)),
  );
};

const getWarrantyProduct = (warranty) => {
  return warranty?.product || warranty || {};
};

const getWarrantyStatusLabel = (daysRemaining) => {
  if (daysRemaining === null) return "Unknown";
  if (daysRemaining < 0) return "Expired";
  if (daysRemaining === 0) return "Expires today";
  if (daysRemaining <= 30) return "Expiring";

  return "Active";
};

/* =========================================================
   ACTIVITY HELPERS
========================================================= */

const getActivityPresentation = (activity) => {
  const type = activity?.type || "";

  if (type.startsWith("product-")) {
    return { icon: "package", tone: "success" };
  }

  if (type.startsWith("document-")) {
    return { icon: "file", tone: "info" };
  }

  if (type.startsWith("claim-")) {
    return { icon: "claims", tone: "warning" };
  }

  if (type.startsWith("service-")) {
    return { icon: "shield", tone: "success" };
  }

  return { icon: "activity", tone: "neutral" };
};

/* =========================================================
   EMPTY STATE
========================================================= */

const renderEmptyState = (icon, title, description, link, linkLabel) => {
  return `
    <div class="dashboard-empty-state">

      <span class="dashboard-empty-icon">
        ${dashboardIcons[icon] || dashboardIcons.activity}
      </span>

      <strong>${escapeHTML(title)}</strong>

      <p>${escapeHTML(description)}</p>

      ${
        link
          ? `
            <a href="${link}" class="dashboard-text-link">
              ${escapeHTML(linkLabel)}
              ${dashboardIcons.arrow}
            </a>
          `
          : ""
      }

    </div>
  `;
};

/* =========================================================
   STAT CARDS
========================================================= */

const renderStatCard = (stat) => {
  return `
    <article class="dashboard-stat-card">

      <div class="dashboard-stat-top">

        <span class="dashboard-stat-icon is-${stat.tone}">
          ${dashboardIcons[stat.icon]}
        </span>

        <span class="dashboard-stat-label">
          ${escapeHTML(stat.label)}
        </span>

      </div>

      <div class="dashboard-stat-value">
        ${toNumber(stat.value)}
      </div>

      <p class="dashboard-stat-detail">
        ${escapeHTML(stat.detail)}
      </p>

    </article>
  `;
};

const renderStats = (
  productStats = {},
  warrantyStats = {},
  claimStats = {},
) => {
  const openClaims =
    toNumber(claimStats.submitted) + toNumber(claimStats.underReview);

  const stats = [
    {
      label: "Total products",
      value: productStats.totalProducts,
      detail: "Products in your vault",
      icon: "package",
      tone: "neutral",
    },
    {
      label: "Active warranties",
      value: warrantyStats.active,
      detail: "Currently protected",
      icon: "shield",
      tone: "success",
    },
    {
      label: "Expiring soon",
      value: warrantyStats.expiring,
      detail: "Within the next 30 days",
      icon: "clock",
      tone: "warning",
    },
    {
      label: "Open claims",
      value: openClaims,
      detail: "Submitted or under review",
      icon: "claims",
      tone: "info",
    },
  ];

  return stats.map(renderStatCard).join("");
};

/* =========================================================
   WARRANTY SECTION
========================================================= */

const renderExpiringWarranty = (warranty) => {
  const product = getWarrantyProduct(warranty);

  const daysRemaining = getWarrantyDaysRemaining(product);
  const progress = getWarrantyProgress(product);
  const status = getWarrantyStatusLabel(daysRemaining);

  const remainingText =
    daysRemaining === null
      ? "Date unavailable"
      : daysRemaining === 0
        ? "Expires today"
        : daysRemaining < 0
          ? `Expired ${Math.abs(daysRemaining)} days ago`
          : `${daysRemaining} days left`;

  const tone =
    daysRemaining !== null && daysRemaining <= 7 ? "danger" : "warning";

  return `
    <article class="dashboard-warranty-item">

      <div class="dashboard-warranty-main">

        <div class="dashboard-product-placeholder">
          ${dashboardIcons.package}
        </div>

        <div class="dashboard-warranty-info">

          <strong>
            ${escapeHTML(product.name || "Unnamed product")}
          </strong>

          <span>
            ${escapeHTML(product.brand || "Unknown brand")}
            ·
            ${escapeHTML(product.category || "Uncategorized")}
          </span>

        </div>

      </div>

      <div class="dashboard-warranty-progress">

        <div class="dashboard-progress-track">
          <span style="width: ${progress}%"></span>
        </div>

        <small>${escapeHTML(remainingText)}</small>

      </div>

      <div class="dashboard-warranty-expiry">

        <span class="dashboard-status-badge is-${tone}">
          ${escapeHTML(status)}
        </span>

        <small>
          Expires ${escapeHTML(
            formatDate(product.warrantyEndDate || product.endDate),
          )}
        </small>

      </div>

    </article>
  `;
};

const renderWarrantySection = (warranties, warrantyStats) => {
  if (warranties.length) {
    return warranties.map(renderExpiringWarranty).join("");
  }

  if (
    toNumber(warrantyStats?.active) === 0 &&
    toNumber(warrantyStats?.expiring) === 0
  ) {
    return renderEmptyState(
      "shield",
      "No warranties yet",
      "Add a product with warranty details to track its coverage here.",
      "#/products/new",
      "Add a product",
    );
  }

  return renderEmptyState(
    "shield",
    "You're all caught up",
    "No warranties are expiring within the next 30 days.",
    "#/warranties",
    "View warranties",
  );
};

/* =========================================================
   ACTIVITY SECTION
========================================================= */

const renderActivity = (activity) => {
  const presentation = getActivityPresentation(activity);

  return `
    <article class="dashboard-activity-item">

      <span class="dashboard-activity-icon is-${presentation.tone}">
        ${dashboardIcons[presentation.icon]}
      </span>

      <div class="dashboard-activity-content">

        <strong>
          ${escapeHTML(activity.title || "Activity")}
        </strong>

        <p>
          ${escapeHTML(activity.description || "")}
        </p>

        <small>
          ${escapeHTML(formatRelativeTime(activity.createdAt))}
        </small>

      </div>

    </article>
  `;
};

const renderActivitySection = (activities) => {
  return activities.length
    ? activities.map(renderActivity).join("")
    : renderEmptyState(
        "activity",
        "No recent activity",
        "Your product, document and service activities will appear here.",
        "#/products/new",
        "Add your first product",
      );
};

/* =========================================================
   SERVICE SECTION
========================================================= */

const renderService = (service) => {
  return `
    <article class="dashboard-activity-item">

      <span class="dashboard-activity-icon is-success">
        ${dashboardIcons.shield}
      </span>

      <div class="dashboard-activity-content">

        <strong>
          ${escapeHTML(service.serviceType || "Service")}
          ·
          ${escapeHTML(service.productName || "Product")}
        </strong>

        <p>
          ${escapeHTML(service.description || "Service record added")}
        </p>

        <small>
          ${escapeHTML(formatDate(service.serviceDate))}
        </small>

      </div>

    </article>
  `;
};

const renderServiceSection = (services) => {
  return services.length
    ? services.slice(0, 3).map(renderService).join("")
    : renderEmptyState(
        "shield",
        "No service records yet",
        "Your product service history will appear here.",
        "#/services",
        "View services",
      );
};

/* =========================================================
   DASHBOARD CONTENT
========================================================= */

const renderDashboardContent = (data = null) => {
  const userName = escapeHTML(getUserDisplayName(data?.user));

  if (!data) {
    return `
      <div class="dashboard-page">

        <section class="dashboard-welcome">

          <div>
            <span class="dashboard-eyebrow">
              YOUR WORKSPACE
            </span>

            <h1>
              ${getGreeting()}, ${userName}.
            </h1>

            <p>
              Loading your products and warranty information...
            </p>
          </div>

        </section>

        <div class="dashboard-loading">
          Loading your dashboard...
        </div>

      </div>
    `;
  }

  const {
    productStats,
    warrantyStats,
    claimStats,
    expiringWarranties,
    activities,
    services,
    documents,
  } = data;

  const openClaims =
    toNumber(claimStats.submitted) + toNumber(claimStats.underReview);

  const insightTitle =
    expiringWarranties.length > 0
      ? "Stay ahead of expiry dates."
      : toNumber(warrantyStats.active) > 0
        ? "Your warranties are looking good."
        : "Start protecting your purchases.";

  const insightDescription =
    expiringWarranties.length > 0
      ? `You have ${expiringWarranties.length} warranties expiring within the next 30 days. Review your documents and prepare for service if needed.`
      : toNumber(warrantyStats.active) > 0
        ? "Keep your purchase invoices and warranty certificates safely stored in your digital vault."
        : "Add your products and their warranty details to keep all your purchase information organized in one place.";

  return `
    <div class="dashboard-page">

      <!-- WELCOME -->

      <section class="dashboard-welcome">

        <div>

          <span class="dashboard-eyebrow">
            YOUR WORKSPACE
          </span>

          <h1>
            ${getGreeting()}, ${userName}.
          </h1>

          <p>
            Here's what's happening with your products and warranties.
          </p>

        </div>

        <div class="dashboard-welcome-actions">

          <span class="dashboard-current-date">
            ${dashboardIcons.calendar}
            ${getFormattedDate()}
          </span>

          <a href="#/products/new" class="btn btn-primary">
            ${dashboardIcons.plus}
            Add product
          </a>

        </div>

      </section>

      <!-- STATISTICS -->

      <section
        class="dashboard-stats-grid"
        aria-label="Overview statistics"
      >
        ${renderStats(productStats, warrantyStats, claimStats)}
      </section>

      <!-- MAIN GRID -->

      <section class="dashboard-main-grid">

        <!-- EXPIRING WARRANTIES -->

        <div class="dashboard-panel dashboard-warranty-panel">

          <div class="dashboard-panel-header">

            <div>
              <span class="dashboard-section-eyebrow">
                ATTENTION REQUIRED
              </span>

              <h2>Expiring warranties</h2>

              <p>
                Keep track of products that need your attention.
              </p>
            </div>

            <a href="#/warranties" class="dashboard-text-link">
              View all
              ${dashboardIcons.arrow}
            </a>

          </div>

          <div class="dashboard-warranty-list">
            ${renderWarrantySection(expiringWarranties, warrantyStats)}
          </div>

        </div>

        <!-- QUICK ACTIONS -->

        <div class="dashboard-panel dashboard-quick-panel">

          <div class="dashboard-panel-header">

            <div>
              <span class="dashboard-section-eyebrow">
                GET STARTED
              </span>

              <h2>Quick actions</h2>

              <p>
                Manage your digital proof with ease.
              </p>
            </div>

          </div>

          <div class="dashboard-quick-actions">

            <a href="#/products/new" class="dashboard-quick-action">

              <span class="dashboard-quick-icon is-primary">
                ${dashboardIcons.plus}
              </span>

              <span>
                <strong>Add a product</strong>
                <small>Register a new purchase</small>
              </span>

              ${dashboardIcons.arrow}

            </a>

            <a href="#/documents" class="dashboard-quick-action">

              <span class="dashboard-quick-icon is-neutral">
                ${dashboardIcons.file}
              </span>

              <span>
                <strong>Upload a document</strong>
                <small>
                  ${documents.length} documents in your vault
                </small>
              </span>

              ${dashboardIcons.arrow}

            </a>

            <a href="#/claims" class="dashboard-quick-action">

              <span class="dashboard-quick-icon is-warning">
                ${dashboardIcons.claims}
              </span>

              <span>
                <strong>Track a claim</strong>
                <small>${openClaims} open claims</small>
              </span>

              ${dashboardIcons.arrow}

            </a>

          </div>

        </div>

      </section>

      <!-- BOTTOM GRID -->

      <section class="dashboard-bottom-grid">

        <!-- RECENT ACTIVITY -->

        <div class="dashboard-panel dashboard-activity-panel">

          <div class="dashboard-panel-header">

            <div>
              <span class="dashboard-section-eyebrow">
                YOUR LATEST UPDATES
              </span>

              <h2>Recent activity</h2>

              <p>
                A timeline of what's happening in your workspace.
              </p>
            </div>

          </div>

          <div class="dashboard-activity-list">
            ${renderActivitySection(activities)}
          </div>

        </div>

        <!-- INSIGHT -->

        <div class="dashboard-panel dashboard-insight-panel">

          <span class="dashboard-insight-icon">
            ${dashboardIcons.activity}
          </span>

          <span class="dashboard-section-eyebrow">
            WARRANTY INSIGHT
          </span>

          <h2>
            ${escapeHTML(insightTitle)}
          </h2>

          <p>
            ${escapeHTML(insightDescription)}
          </p>

          <a href="#/warranties" class="btn btn-secondary">
            Review warranties
            ${dashboardIcons.arrow}
          </a>

        </div>

      </section>

      <!-- SERVICES -->

      <section class="dashboard-panel dashboard-service-panel">

        <div class="dashboard-panel-header">

          <div>
            <span class="dashboard-section-eyebrow">
              MAINTENANCE HISTORY
            </span>

            <h2>Recent services</h2>

            <p>
              Your latest product repairs and maintenance records.
            </p>
          </div>

          <a href="#/services" class="dashboard-text-link">
            View all
            ${dashboardIcons.arrow}
          </a>

        </div>

        <div class="dashboard-service-list">
          ${renderServiceSection(services)}
        </div>

      </section>

      <!-- FOOTER -->

      <footer class="dashboard-footer">
        <span>ProofPath Workspace</span>
        <span>Every product has a story.</span>
      </footer>

    </div>
  `;
};

const loadDashboardData = async () => {
  const user = getCurrentUser();

  if (!user?.id) {
    throw new Error("Your session has expired. Please log in again.");
  }

  const [
    productStats,
    warrantyStats,
    claimStats,
    expiringWarranties,
    activities,
    services,
    documents,
  ] = await Promise.all([
    Promise.resolve(getProductStats()),
    Promise.resolve(getWarrantyStats()),
    Promise.resolve(getClaimStats()),
    Promise.resolve(getExpiringWarranties(30)),
    Promise.resolve(getRecentActivities(5)),
    Promise.resolve(getServiceRecords({ sort: "recent" })),
    getDocuments(),
  ]);

  return {
    user,
    productStats: productStats || {},
    warrantyStats: warrantyStats || {},
    claimStats: claimStats || {},
    expiringWarranties: toArray(expiringWarranties),
    activities: toArray(activities),
    services: toArray(services),
    documents: toArray(documents),
  };
};

const animateDashboard = (page) => {
  const gsap = window.gsap;

  if (!gsap || !page) {
    return () => {};
  }

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (prefersReducedMotion) {
    return () => {};
  }

  // Scope every animation to this dashboard instance.
  const context = gsap.context(() => {
    const welcome = page.querySelectorAll(".dashboard-welcome > div");

    const statCards = page.querySelectorAll(".dashboard-stat-card");

    const panels = page.querySelectorAll(".dashboard-panel");

    const listItems = page.querySelectorAll(
      ".dashboard-warranty-item, .dashboard-activity-item",
    );

    const progressBars = page.querySelectorAll(
      ".dashboard-progress-track span",
    );

    if (welcome.length) {
      gsap.fromTo(
        welcome,
        { y: 18, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          stagger: 0.12,
          ease: "power3.out",
        },
      );
    }

    if (statCards.length) {
      gsap.fromTo(
        statCards,
        { y: 22, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.5,
          stagger: 0.09,
          delay: 0.2,
          ease: "power3.out",
        },
      );
    }

    if (panels.length) {
      gsap.fromTo(
        panels,
        { y: 20, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.55,
          stagger: 0.1,
          delay: 0.35,
          ease: "power3.out",
        },
      );
    }

    if (listItems.length) {
      gsap.fromTo(
        listItems,
        { x: -12, autoAlpha: 0 },
        {
          x: 0,
          autoAlpha: 1,
          duration: 0.45,
          stagger: 0.08,
          delay: 0.5,
          ease: "power2.out",
        },
      );
    }

    if (progressBars.length) {
      gsap.fromTo(
        progressBars,
        {
          scaleX: 0,
          transformOrigin: "left center",
        },
        {
          scaleX: 1,
          duration: 0.9,
          stagger: 0.1,
          delay: 0.65,
          ease: "power2.out",
        },
      );
    }
  }, page);

  // Revert animations and inline styles when dashboard is removed.
  return () => context.revert();
};

function attachHoverInteractions(page) {
  if (!page) {
    return () => {};
  }

  const gsap = window.gsap;

  if (!gsap) {
    return () => {};
  }

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (prefersReducedMotion) {
    return () => {};
  }

  const targets = page.querySelectorAll(
    ".dashboard-stat-card, .dashboard-quick-action, .dashboard-warranty-item",
  );

  const handleEnter = (event) => {
    gsap.to(event.currentTarget, {
      y: -4,
      duration: 0.22,
      ease: "power2.out",
    });
  };

  const handleLeave = (event) => {
    gsap.to(event.currentTarget, {
      y: 0,
      duration: 0.25,
      ease: "power2.out",
    });
  };

  targets.forEach((element) => {
    element.addEventListener("pointerenter", handleEnter);
    element.addEventListener("pointerleave", handleLeave);
  });

  return () => {
    targets.forEach((element) => {
      element.removeEventListener("pointerenter", handleEnter);
      element.removeEventListener("pointerleave", handleLeave);

      gsap.killTweensOf(element);
    });
  };
}

export function renderDashboardPage() {
  return `
    <div class="app-layout">

      ${renderSidebar()}

      <div class="app-main">

        ${renderHeader()}

        <main
          class="app-content dashboard-content dashboard-wide"
          id="app-page-content"
          tabindex="-1"
        >
          ${renderDashboardContent()}
        </main>

      </div>

    </div>
  `;
}

export function initializeDashboardPage() {
  const cleanupSidebar = initializeSidebar();
  const cleanupHeader = initializeHeader();

  const content = document.querySelector(".dashboard-content");

  if (!content) {
    cleanupSidebar?.();
    cleanupHeader?.();

    return () => {};
  }

  let isActive = true;
  let isLoading = false;
  let refreshPending = false;

  let hoverCleanup = () => {};
  let animationCleanup = () => {};

  const renderErrorState = (error) => {
    content.innerHTML = `
      <div class="dashboard-page">

        <section class="dashboard-error-state">

          <h2>
            Unable to load your dashboard
          </h2>

          <p>
            ${escapeHTML(error?.message || "Please try again.")}
          </p>

          <button
            class="btn btn-primary"
            type="button"
            data-dashboard-retry
          >
            Try again
          </button>

        </section>

      </div>
    `;
  };

  const cleanupDashboardEffects = () => {
    hoverCleanup?.();
    animationCleanup?.();

    hoverCleanup = () => {};
    animationCleanup = () => {};
  };


  const refreshDashboard = async () => {
    if (!isActive) return;

    // Do not lose an update event while loading.
    if (isLoading) {
      refreshPending = true;
      return;
    }

    isLoading = true;
    refreshPending = false;

    try {
      const data = await loadDashboardData();

      if (!isActive) return;

      // Remove old listeners and animations before replacing DOM.
      cleanupDashboardEffects();

      content.innerHTML = renderDashboardContent(data);

      const updatedPage = content.querySelector(".dashboard-page");

      if (updatedPage) {
        animationCleanup = animateDashboard(updatedPage);
        hoverCleanup = attachHoverInteractions(updatedPage);
      }
    } catch (error) {
      console.error("Dashboard loading failed:", error);

      if (isActive) {
        cleanupDashboardEffects();
        renderErrorState(error);
      }
    } finally {
      isLoading = false;

      // Process events received during the previous request.
      if (isActive && refreshPending) {
        refreshPending = false;
        refreshDashboard();
      }
    }
  };

  const handleRetry = () => {
    refreshDashboard();
  };

  const handleContentClick = (event) => {
    const retryButton = event.target.closest("[data-dashboard-retry]");

    if (retryButton) {
      handleRetry();
    }
  };

  content.addEventListener("click", handleContentClick);

  const eventNames = [
    "proofpath:products-updated",
    "proofpath:claims-updated",
    "proofpath:services-updated",
    "proofpath:activities-updated",
    "proofpath:documents-updated",
    "proofpath:ownership-updated",
    "proofpath:storage-updated",
  ];

  const handleDataUpdate = () => {
    refreshDashboard();
  };

  // Listen on window, matching the application's custom events.
  eventNames.forEach((eventName) => {
    window.addEventListener(eventName, handleDataUpdate);
  });

  refreshDashboard();

  return () => {
    isActive = false;
    refreshPending = false;

    eventNames.forEach((eventName) => {
      window.removeEventListener(eventName, handleDataUpdate);
    });

    content.removeEventListener("click", handleContentClick);

    cleanupDashboardEffects();

    cleanupSidebar?.();
    cleanupHeader?.();
  };
}
