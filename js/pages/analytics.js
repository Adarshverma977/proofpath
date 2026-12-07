import {
  ANALYTICS_RANGES,
  getAnalyticsDashboardData,
} from "../modules/analytics.js";

import { renderSidebar, initializeSidebar } from "../components/sidebar.js";
import { renderHeader, initializeHeader } from "../components/header.js";

const CURRENCY = "INR";

let analyticsData = null;
let activeRange = ANALYTICS_RANGES.THIRTY_DAYS;
let pageContext = null;

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: CURRENCY,
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatNumber = (value) =>
  new Intl.NumberFormat("en-IN").format(Number(value) || 0);

const formatFileSize = (bytes) => {
  const size = Number(bytes) || 0;

  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const escapeHTML = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });

const getRangeLabel = (range) => {
  const labels = {
    "7d": "Last 7 days",
    "30d": "Last 30 days",
    "90d": "Last 90 days",
    "12m": "Last 12 months",
    all: "All time",
  };

  return labels[range] || "Last 30 days";
};

const renderMetricCard = ({ label, value, description, icon, accent = "" }) => `
  <article class="analytics-metric-card ${accent}">
    <div class="analytics-metric-top">
      <span class="analytics-metric-icon">${icon}</span>
      <span class="analytics-metric-label">${label}</span>
    </div>

    <div class="analytics-metric-value" data-count="${Number(value) || 0}">
      ${formatNumber(value)}
    </div>

    <p class="analytics-metric-description">${description}</p>
  </article>
`;

const renderOverview = (overview) => `
  <section class="analytics-section">
    <div class="analytics-section-heading">
      <div>
        <span class="analytics-eyebrow">YOUR INVENTORY</span>
        <h2>Overview</h2>
        <p>A snapshot of your registered products and records.</p>
      </div>
    </div>

    <div class="analytics-metrics-grid">
      ${renderMetricCard({
        label: "Total products",
        value: overview.totalProducts,
        description: "Products registered",
        icon: "◈",
      })}

      ${renderMetricCard({
        label: "Purchase value",
        value: overview.totalPurchaseValue,
        description: "Combined purchase value",
        icon: "₹",
        accent: "analytics-metric-primary",
      })}

      ${renderMetricCard({
        label: "Active warranties",
        value: overview.activeWarranties,
        description: "Currently protected products",
        icon: "✓",
      })}

      ${renderMetricCard({
        label: "Expiring soon",
        value: overview.expiringWarranties,
        description: "Warranties nearing expiry",
        icon: "◷",
        accent: "analytics-metric-warning",
      })}

      ${renderMetricCard({
        label: "Expired warranties",
        value: overview.expiredWarranties,
        description: "Protection period ended",
        icon: "!",
        accent: "analytics-metric-danger",
      })}

      ${renderMetricCard({
        label: "Upcoming warranties",
        value: overview.upcomingWarranties,
        description: "Protection starts in future",
        icon: "↗",
      })}
    </div>
  </section>
`;

const renderDistribution = (items, key, options = {}) => {
  const total = items.reduce((sum, item) => sum + item.value, 0);

  if (!items.length || !total) {
    return `<div class="analytics-empty-state">No distribution data available yet.</div>`;
  }

  return `
    <div class="analytics-distribution">
      <div class="analytics-distribution-list">
        ${items
          .map(
            (item) => `
          <div class="analytics-distribution-item">
            <div class="analytics-distribution-info">
              <span
                class="analytics-dot ${options.colorClass || ""}"
                style="--item-color: ${item.color || "var(--analytics-primary)"}"
              ></span>
              <span>${escapeHTML(item.label)}</span>
            </div>

            <div class="analytics-distribution-values">
              <strong>${formatNumber(item.value)}</strong>
              <span>${item.percentage}%</span>
            </div>

            <div class="analytics-progress-track">
              <span
                class="analytics-progress-fill"
                style="--bar-width: ${item.percentage}%; --item-color: ${item.color || "var(--analytics-primary)"}"
              ></span>
            </div>
          </div>
        `,
          )
          .join("")}
      </div>
    </div>
  `;
};

const renderWarrantyAnalytics = (warranty) => {
  const colors = {
    active: "#0D9488",
    expiring: "#D97706",
    expired: "#DC5A52",
    upcoming: "#6489CE",
  };

  const items = warranty.distribution.map((item) => ({
    label: item.label,
    value: item.value,
    percentage: item.percentage,
    color: colors[item.status] || "#78716C",
  }));

  return `
    <section class="analytics-panel">
      <div class="analytics-panel-heading">
        <div>
          <span class="analytics-eyebrow">PROTECTION</span>
          <h3>Warranty distribution</h3>
          <p>${formatNumber(warranty.total)} warranties tracked</p>
        </div>
      </div>

      ${renderDistribution(items, "status")}

      <div class="analytics-panel-footer">
        <span>Upcoming expirations</span>
        <strong>${warranty.upcomingExpirations.length} records</strong>
      </div>

      <div class="analytics-expiration-list">
        ${
          warranty.upcomingExpirations.length
            ? warranty.upcomingExpirations
                .map(
                  (item) => `
              <div class="analytics-expiration-item">
                <div>
                  <strong>${escapeHTML(item.productName || item.name || "Product")}</strong>
                  <span>${formatDate(item.warrantyEndDate || item.endDate)}</span>
                </div>

                <span class="analytics-days-left">
                  ${item.daysRemaining} days left
                </span>
              </div>
            `,
                )
                .join("")
            : `<p class="analytics-muted">No upcoming expirations found.</p>`
        }
      </div>
    </section>
  `;
};

const renderProductAnalytics = (products) => {
  const items = products.distribution.map((item, index) => ({
    label: item.category,
    value: item.count,
    percentage: item.percentage,
    color: [
      "#0D9488",
      "#6489CE",
      "#D97706",
      "#9B7ACB",
      "#D66F54",
      "#6B9B73",
      "#8B8277",
    ][index % 7],
  }));

  return `
    <section class="analytics-panel">
      <div class="analytics-panel-heading">
        <div>
          <span class="analytics-eyebrow">INVENTORY</span>
          <h3>Product categories</h3>
          <p>How your registered products are distributed.</p>
        </div>
      </div>

      ${
        items.length
          ? renderDistribution(items, "category")
          : `<div class="analytics-empty-state">Add products to see category analytics.</div>`
      }

      ${
        products.topCategory
          ? `
            <div class="analytics-insight">
              <span>Largest category</span>
              <strong>${escapeHTML(products.topCategory.category)}</strong>
              <p>${products.topCategory.count} products · ${products.topCategory.percentage}% of inventory</p>
            </div>
          `
          : ""
      }
    </section>
  `;
};

const renderServiceAnalytics = (services) => `
  <section class="analytics-panel">
    <div class="analytics-panel-heading">
      <div>
        <span class="analytics-eyebrow">MAINTENANCE</span>
        <h3>Service analytics</h3>
        <p>Your repair and maintenance activity.</p>
      </div>
    </div>

    <div class="analytics-service-summary">
      <div>
        <span>Total service records</span>
        <strong>${formatNumber(services.totalServices)}</strong>
      </div>

      <div>
        <span>Total known expenses</span>
        <strong>${formatCurrency(services.totalCost)}</strong>
      </div>

      <div>
        <span>Average known expense</span>
        <strong>${formatCurrency(services.averageKnownCost)}</strong>
      </div>

      <div>
        <span>Warranty covered</span>
        <strong>${services.warrantyCoveredPercentage}%</strong>
      </div>
    </div>

    <div class="analytics-service-types">
      <h4>Service type breakdown</h4>

      ${
        services.distribution.length
          ? services.distribution
              .map(
                (item) => `
            <div class="analytics-type-row">
              <div>
                <span>${escapeHTML(item.label)}</span>
                <strong>${item.count}</strong>
              </div>

              <div class="analytics-progress-track">
                <span
                  class="analytics-progress-fill"
                  style="--bar-width: ${item.percentage}%;"
                ></span>
              </div>
            </div>
          `,
              )
              .join("")
          : `<p class="analytics-muted">No service records available.</p>`
      }
    </div>

    <div class="analytics-panel-footer">
      <span>Recent service activity</span>
      <strong>${services.recentServices.length} records</strong>
    </div>

    <div class="analytics-recent-list">
      ${
        services.recentServices.length
          ? services.recentServices
              .map(
                (service) => `
            <div class="analytics-recent-item">
              <div>
                <strong>${escapeHTML(service.productName || "Product")}</strong>
                <span>${escapeHTML(service.serviceType || "Service")}</span>
              </div>

              <div>
                <strong>${service.cost == null ? "Not recorded" : formatCurrency(service.cost)}</strong>
                <span>${formatDate(service.serviceDate)}</span>
              </div>
            </div>
          `,
              )
              .join("")
          : `<p class="analytics-muted">Your service history will appear here.</p>`
      }
    </div>
  </section>
`;

const renderDocumentAnalytics = (documents) => `
  <section class="analytics-panel">
    <div class="analytics-panel-heading">
      <div>
        <span class="analytics-eyebrow">DOCUMENT VAULT</span>
        <h3>Document analytics</h3>
        <p>Your stored proof and warranty documents.</p>
      </div>
    </div>

    <div class="analytics-document-summary">
      <div>
        <span>Total documents</span>
        <strong>${formatNumber(documents.totalDocuments)}</strong>
      </div>

      <div>
        <span>Document size</span>
        <strong>${formatFileSize(documents.totalSize)}</strong>
      </div>
    </div>

    <div class="analytics-document-categories">
      ${documents.distribution
        .map(
          (item) => `
        <div class="analytics-document-row">
          <div>
            <span>${escapeHTML(item.label)}</span>
            <strong>${item.count}</strong>
          </div>

          <div class="analytics-progress-track">
            <span
              class="analytics-progress-fill"
              style="--bar-width: ${item.percentage}%;"
            ></span>
          </div>

          <small>${formatFileSize(item.size)}</small>
        </div>
      `,
        )
        .join("")}
    </div>

    <div class="analytics-panel-footer">
      <span>Recently added</span>
      <strong>${documents.recentDocuments.length} records</strong>
    </div>

    <div class="analytics-recent-list">
      ${
        documents.recentDocuments.length
          ? documents.recentDocuments
              .map(
                (document) => `
            <div class="analytics-recent-item">
              <div>
                <strong>${escapeHTML(document.name || "Untitled document")}</strong>
                <span>${escapeHTML(document.category || "Document")}</span>
              </div>

              <div>
                <strong>${formatFileSize(document.size)}</strong>
                <span>${formatDate(document.createdAt)}</span>
              </div>
            </div>
          `,
              )
              .join("")
          : `<p class="analytics-muted">Your documents will appear here.</p>`
      }
    </div>
  </section>
`;

const renderDateRangeSummary = (dateRange) => `
  <section class="analytics-range-summary">
    <div class="analytics-section-heading">
      <div>
        <span class="analytics-eyebrow">PERIOD PERFORMANCE</span>
        <h2>${getRangeLabel(dateRange.range)}</h2>
        <p>Activity recorded within the selected period.</p>
      </div>
    </div>

    <div class="analytics-period-grid">
      <div class="analytics-period-card">
        <span>Products purchased</span>
        <strong>${formatNumber(dateRange.products.total)}</strong>
        <small>${formatCurrency(dateRange.products.purchaseValue)} purchase value</small>
      </div>

      <div class="analytics-period-card">
        <span>Services completed</span>
        <strong>${formatNumber(dateRange.services.total)}</strong>
        <small>${formatCurrency(dateRange.services.totalCost)} known expenses</small>
      </div>

      <div class="analytics-period-card">
        <span>Documents added</span>
        <strong>${formatNumber(dateRange.documents.total)}</strong>
        <small>${formatFileSize(dateRange.documents.totalSize)} stored</small>
      </div>
    </div>
  </section>
`;

const renderMonthlyTrends = (trends) => {
  const maxValue = Math.max(
    1,
    ...trends.flatMap((item) => [item.products, item.services, item.documents]),
  );

  return `
    <section class="analytics-panel analytics-trends-panel">
      <div class="analytics-panel-heading">
        <div>
          <span class="analytics-eyebrow">ACTIVITY</span>
          <h3>Monthly activity</h3>
          <p>Product purchases, services and document additions.</p>
        </div>
      </div>

      <div class="analytics-chart-legend">
        <span><i class="analytics-legend-products"></i>Products</span>
        <span><i class="analytics-legend-services"></i>Services</span>
        <span><i class="analytics-legend-documents"></i>Documents</span>
      </div>

      ${
        trends.length
          ? `
            <div class="analytics-trend-chart">
              ${trends
                .map(
                  (month) => `
                <div class="analytics-trend-column">
                  <div class="analytics-trend-bars">
                    <span
                      class="analytics-trend-bar analytics-legend-products"
                      style="--bar-height: ${(month.products / maxValue) * 100}%"
                      title="${month.products} products"
                    ></span>

                    <span
                      class="analytics-trend-bar analytics-legend-services"
                      style="--bar-height: ${(month.services / maxValue) * 100}%"
                      title="${month.services} services"
                    ></span>

                    <span
                      class="analytics-trend-bar analytics-legend-documents"
                      style="--bar-height: ${(month.documents / maxValue) * 100}%"
                      title="${month.documents} documents"
                    ></span>
                  </div>

                  <span class="analytics-trend-label">${escapeHTML(month.label)}</span>
                </div>
              `,
                )
                .join("")}
            </div>
          `
          : `<div class="analytics-empty-state">No monthly activity available.</div>`
      }

      <div class="analytics-trend-note">
        Service expenses across these months:
        <strong>${formatCurrency(trends.reduce((sum, item) => sum + item.serviceCost, 0))}</strong>
      </div>
    </section>
  `;
};

const renderStorageSummary = (storage) => `
  <section class="analytics-storage-card">
    <div>
      <span class="analytics-eyebrow">LOCAL ENVIRONMENT</span>
      <h3>Browser storage</h3>
      <p>This estimate represents storage used by this website's origin in your browser, not only your ProofPath account.</p>
    </div>

    <div class="analytics-storage-values">
      <strong>${formatFileSize(storage.usage)}</strong>
      <span>Used</span>
      <strong>${formatFileSize(storage.quota)}</strong>
      <span>Available quota</span>
    </div>
  </section>
`;

const renderAnalyticsContent = (data) => `
  <div class="analytics-page">
    <section class="analytics-hero">
      <div>
        <span class="analytics-eyebrow">PROOFPATH INTELLIGENCE</span>
        <h1>Analytics overview</h1>
        <p>Understand your products, warranties, maintenance and documents in one place.</p>
      </div>

      <div class="analytics-hero-meta">
        <span>Last updated</span>
        <strong>${formatDate(data.generatedAt)}</strong>
      </div>
    </section>

    <div class="analytics-toolbar">
      <div>
        <span class="analytics-toolbar-label">Reporting period</span>
        <p>Choose a period to filter activity.</p>
      </div>

      <div class="analytics-range-controls" role="group" aria-label="Analytics date range">
        ${[
          ["7d", "7D"],
          ["30d", "30D"],
          ["90d", "90D"],
          ["12m", "12M"],
          ["all", "All time"],
        ]
          .map(
            ([value, label]) => `
          <button
            class="analytics-range-button ${activeRange === value ? "is-active" : ""}"
            type="button"
            data-range="${value}"
            aria-pressed="${activeRange === value}"
          >
            ${label}
          </button>
        `,
          )
          .join("")}
      </div>
    </div>

    ${renderOverview(data.overview)}

    <div class="analytics-two-column">
      ${renderWarrantyAnalytics(data.warranty)}
      ${renderProductAnalytics(data.products)}
    </div>

    <section class="analytics-section">
      ${renderDateRangeSummary(data.dateRange)}
    </section>

    ${renderMonthlyTrends(data.trends)}

    <div class="analytics-two-column analytics-detail-grid">
      ${renderServiceAnalytics(data.services)}
      ${renderDocumentAnalytics(data.documents)}
    </div>

    ${renderStorageSummary(data.browserStorage)}

    <p class="analytics-disclaimer">
      Analytics are calculated from locally stored ProofPath data in this browser.
      Browser storage estimates are origin-wide and may include other website data.
    </p>
  </div>
`;

const renderLoading = () => `
  <div class="analytics-loading">
    <span class="analytics-loader"></span>
    <p>Preparing your analytics...</p>
  </div>
`;

const renderError = (message) => `
  <div class="analytics-error">
    <h2>Unable to load analytics</h2>
    <p>${escapeHTML(message)}</p>

    <button class="analytics-retry-button" type="button" data-analytics-retry>
      Try again
    </button>
  </div>
`;

const animateAnalytics = () => {
  if (!window.gsap) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (reducedMotion) return;

  const context = window.gsap.context(() => {
    window.gsap.from(".analytics-hero, .analytics-toolbar", {
      opacity: 0,
      duration: 0.35,
      stagger: 0.08,
      ease: "power2.out",
    });

    window.gsap.from(".analytics-metric-card", {
      opacity: 0,
      duration: 0.4,
      stagger: 0.06,
      ease: "power2.out",
      clearProps: "opacity",
    });

    window.gsap.from(
      ".analytics-panel, .analytics-period-card, .analytics-storage-card",
      {
        opacity: 0,
        duration: 0.4,
        stagger: 0.06,
        delay: 0.1,
        ease: "power2.out",
      },
    );

    window.gsap.from(".analytics-progress-fill", {
      scaleX: 0,
      transformOrigin: "left center",
      duration: 0.8,
      stagger: 0.05,
      delay: 0.2,
      ease: "power2.out",
    });

    window.gsap.from(".analytics-trend-bar", {
      scaleY: 0,
      transformOrigin: "bottom center",
      duration: 0.65,
      stagger: 0.035,
      delay: 0.25,
      ease: "power2.out",
    });
  }, "#app-page-content");

  pageContext = context;
};

const loadAnalytics = async () => {
  const content = document.querySelector("#app-page-content");

  if (!content) return;

  content.innerHTML = renderLoading();

  try {
    analyticsData = await getAnalyticsDashboardData({
      range: activeRange,
    });

    content.innerHTML = renderAnalyticsContent(analyticsData);

    animateAnalytics();
    attachAnalyticsEvents(content);
  } catch (error) {
    console.error("Analytics loading failed:", error);

    content.innerHTML = renderError(
      error.message || "Something went wrong while preparing analytics.",
    );

    attachAnalyticsEvents(content);
  }
};

const attachAnalyticsEvents = (container) => {
  container.querySelectorAll("[data-range]").forEach((button) => {
    button.addEventListener("click", async () => {
      const selectedRange = button.dataset.range;

      if (selectedRange === activeRange) return;

      activeRange = selectedRange;

      pageContext?.revert();
      pageContext = null;

      await loadAnalytics();
    });
  });

  container
    .querySelector("[data-analytics-retry]")
    ?.addEventListener("click", loadAnalytics);
};

export const renderAnalyticsPage = () => `
  <div class="app-layout">
    ${renderSidebar()}

    <div class="app-main">
      ${renderHeader()}

      <main
        class="app-content analytics-content"
        id="app-page-content"
        tabindex="-1"
      >
        ${renderLoading()}
      </main>
    </div>
  </div>
`;

export const initializeAnalyticsPage = () => {
  initializeSidebar();
  initializeHeader();

  activeRange = ANALYTICS_RANGES.THIRTY_DAYS;

  loadAnalytics();

  return () => {
    pageContext?.revert();
    pageContext = null;
    analyticsData = null;
  };
};
