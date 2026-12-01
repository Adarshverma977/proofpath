import {
  createTransferRequest,
  approveTransferRequest,
  rejectTransferRequest,
  cancelTransferRequest,
  acceptTransferRequest,
  getOutgoingTransfers,
  getIncomingTransfers,
  getTransferHistory,
  getTransferStats,
  TRANSFER_STATUSES,
} from "../modules/ownership.js";

import { renderSidebar, initializeSidebar } from "../components/sidebar.js";

import { renderHeader, initializeHeader } from "../components/header.js";

import { getProducts } from "../modules/products.js";

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });

const formatDate = (date) => {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
};

const formatRelativeDate = (date) => {
  if (!date) return "";

  const timestamp = new Date(date).getTime();

  if (Number.isNaN(timestamp)) return "";

  const difference = Math.max(
    0,
    Math.ceil((timestamp - Date.now()) / (1000 * 60 * 60 * 24)),
  );

  if (difference === 0) return "Expires today";
  if (difference === 1) return "1 day remaining";

  return `${difference} days remaining`;
};

const getStatusLabel = (status) => {
  const labels = {
    [TRANSFER_STATUSES.PENDING_APPROVAL]: "Pending approval",
    [TRANSFER_STATUSES.PENDING_ACCEPTANCE]: "Awaiting acceptance",
    [TRANSFER_STATUSES.COMPLETED]: "Completed",
    [TRANSFER_STATUSES.REJECTED]: "Rejected",
    [TRANSFER_STATUSES.CANCELLED]: "Cancelled",
    [TRANSFER_STATUSES.EXPIRED]: "Expired",
  };

  return labels[status] || "Unknown";
};

const getStatusClass = (status) => {
  const classes = {
    [TRANSFER_STATUSES.PENDING_APPROVAL]: "pending",
    [TRANSFER_STATUSES.PENDING_ACCEPTANCE]: "awaiting",
    [TRANSFER_STATUSES.COMPLETED]: "completed",
    [TRANSFER_STATUSES.REJECTED]: "rejected",
    [TRANSFER_STATUSES.CANCELLED]: "cancelled",
    [TRANSFER_STATUSES.EXPIRED]: "expired",
  };

  return classes[status] || "unknown";
};

const getProductInitials = (name = "Product") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

const getTransferDirection = (transfer, userId) =>
  transfer.fromUserId === userId ? "outgoing" : "incoming";

const getCurrentUserId = async () => {
  const { getCurrentUser } = await import("../auth/sessionService.js");
  return getCurrentUser()?.id;
};

let pageState = {
  activeTab: "all",
  search: "",
  status: "all",
  products: [],
  transfers: [],
  userId: null,
  loading: false,
};

let pageRoot = null;
let pageController = null;
let animationContext = null;

const getVisibleTransfers = () => {
  let transfers = [...pageState.transfers];

  if (pageState.activeTab === "incoming") {
    transfers = transfers.filter(
      (transfer) => transfer.toUserId === pageState.userId,
    );
  }

  if (pageState.activeTab === "outgoing") {
    transfers = transfers.filter(
      (transfer) => transfer.fromUserId === pageState.userId,
    );
  }

  if (pageState.activeTab === "history") {
    transfers = transfers.filter(
      (transfer) =>
        ![
          TRANSFER_STATUSES.PENDING_APPROVAL,
          TRANSFER_STATUSES.PENDING_ACCEPTANCE,
        ].includes(transfer.status),
    );
  }

  if (pageState.status !== "all") {
    transfers = transfers.filter(
      (transfer) => transfer.status === pageState.status,
    );
  }

  const search = pageState.search.trim().toLowerCase();

  if (search) {
    transfers = transfers.filter((transfer) => {
      const searchable = [
        transfer.productName,
        transfer.productBrand,
        transfer.productModel,
        transfer.fromUserName,
        transfer.fromUserEmail,
        transfer.toUserName,
        transfer.toUserEmail,
        transfer.id,
      ];

      return searchable.some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(search),
      );
    });
  }

  return transfers.sort(
    (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
  );
};

const renderStatCard = (label, value, description, icon, className = "") => `
  <article class="ownership-stat-card ${className}">
    <div class="ownership-stat-top">
      <span class="ownership-stat-label">${label}</span>
      <span class="ownership-stat-icon">${icon}</span>
    </div>
    <strong class="ownership-stat-value" data-stat-value>${value}</strong>
    <span class="ownership-stat-description">${description}</span>
  </article>
`;

const renderStats = (stats) => `
  <section class="ownership-stats" aria-label="Transfer statistics">
    ${renderStatCard(
      "Total transfers",
      stats.total,
      "All transfer activity",
      "↗",
    )}
    ${renderStatCard("Incoming", stats.incoming, "Products coming to you", "↓")}
    ${renderStatCard("Outgoing", stats.outgoing, "Products shared by you", "↑")}
    ${renderStatCard(
      "Pending",
      stats.pending,
      "Awaiting an action",
      "◷",
      "is-pending",
    )}
    ${renderStatCard(
      "Completed",
      stats.completed,
      "Successfully transferred",
      "✓",
      "is-completed",
    )}
  </section>
`;

const renderTransferCard = (transfer) => {
  const direction = getTransferDirection(transfer, pageState.userId);
  const isOutgoing = direction === "outgoing";
  const otherPerson = isOutgoing ? transfer.toUserName : transfer.fromUserName;

  const otherEmail = isOutgoing ? transfer.toUserEmail : transfer.fromUserEmail;

  const status = transfer.status;
  const isOwnerApproval =
    isOutgoing && status === TRANSFER_STATUSES.PENDING_APPROVAL;

  const isRecipientAcceptance =
    !isOutgoing && status === TRANSFER_STATUSES.PENDING_ACCEPTANCE;

  const canCancel =
    isOutgoing &&
    [
      TRANSFER_STATUSES.PENDING_APPROVAL,
      TRANSFER_STATUSES.PENDING_ACCEPTANCE,
    ].includes(status);

  const expiryText = [
    TRANSFER_STATUSES.PENDING_APPROVAL,
    TRANSFER_STATUSES.PENDING_ACCEPTANCE,
  ].includes(status)
    ? formatRelativeDate(transfer.expiresAt)
    : "";

  return `
    <article class="ownership-transfer-card" data-transfer-card="${escapeHTML(transfer.id)}">

      <div class="ownership-transfer-main">

        <div class="ownership-product-symbol">
          ${escapeHTML(getProductInitials(transfer.productName))}
        </div>

        <div class="ownership-transfer-information">
          <div class="ownership-transfer-product-heading">
            <h3>${escapeHTML(transfer.productName)}</h3>
            <span class="ownership-status ownership-status-${getStatusClass(status)}">
              ${escapeHTML(getStatusLabel(status))}
            </span>
          </div>

          <p class="ownership-product-meta">
            ${escapeHTML([transfer.productBrand, transfer.productModel].filter(Boolean).join(" · ") || "Product")}
          </p>

          <div class="ownership-transfer-person">
            <span class="ownership-direction-label">
              ${isOutgoing ? "Transferred to" : "Received from"}
            </span>
            <strong>${escapeHTML(otherPerson || "Unknown user")}</strong>
            <span>${escapeHTML(otherEmail || "")}</span>
          </div>
        </div>

      </div>

      <div class="ownership-transfer-footer">

        <div class="ownership-transfer-date">
          <span>Created ${formatDate(transfer.createdAt)}</span>
          ${expiryText ? `<span class="ownership-expiry">${escapeHTML(expiryText)}</span>` : ""}
        </div>

        <div class="ownership-transfer-actions">
          ${
            isOwnerApproval
              ? `<button class="ownership-button ownership-button-primary" data-action="approve" data-id="${escapeHTML(transfer.id)}">Approve request</button>`
              : ""
          }

          ${
            isRecipientAcceptance
              ? `<button class="ownership-button ownership-button-primary" data-action="accept" data-id="${escapeHTML(transfer.id)}">Accept transfer</button>
                 <button class="ownership-button ownership-button-danger" data-action="reject" data-id="${escapeHTML(transfer.id)}">Reject</button>`
              : ""
          }

          ${
            canCancel
              ? `<button class="ownership-button ownership-button-ghost" data-action="cancel" data-id="${escapeHTML(transfer.id)}">Cancel</button>`
              : ""
          }

          <button class="ownership-button ownership-button-ghost" data-action="details" data-id="${escapeHTML(transfer.id)}">Details</button>
        </div>

      </div>

    </article>
  `;
};

const renderEmptyState = () => `
  <div class="ownership-empty-state">
    <div class="ownership-empty-icon">↗</div>
    <h3>No transfers found</h3>
    <p>
      ${
        pageState.search || pageState.status !== "all"
          ? "Try changing your search or filters."
          : "Your product ownership transfers will appear here."
      }
    </p>
    ${
      pageState.activeTab === "all" || pageState.activeTab === "outgoing"
        ? `<button class="ownership-button ownership-button-primary" data-action="open-create">Create transfer request</button>`
        : ""
    }
  </div>
`;

const renderTransferList = () => {
  const transfers = getVisibleTransfers();

  if (!transfers.length) {
    return renderEmptyState();
  }

  return `
    <div class="ownership-transfer-list">
      ${transfers.map(renderTransferCard).join("")}
    </div>
  `;
};

const renderProductOptions = () => {
  if (!pageState.products.length) {
    return `<option value="">No products available</option>`;
  }

  return `
    <option value="">Select a product</option>
    ${pageState.products
      .map(
        (product) => `
          <option value="${escapeHTML(product.id)}">
            ${escapeHTML(product.name)}${product.brand ? ` — ${escapeHTML(product.brand)}` : ""}
          </option>
        `,
      )
      .join("")}
  `;
};

const renderCreateModal = () => `
  <div class="ownership-modal-backdrop" id="ownership-create-modal" hidden>
    <section
      class="ownership-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ownership-modal-title"
    >
      <div class="ownership-modal-header">
        <div>
          <span class="ownership-eyebrow">PRODUCT OWNERSHIP</span>
          <h2 id="ownership-modal-title">Create transfer request</h2>
          <p>Choose a product and enter the recipient's registered email.</p>
        </div>
        <button type="button" class="ownership-modal-close" data-action="close-modal" aria-label="Close">×</button>
      </div>

      <form id="ownership-create-form" class="ownership-form">

        <label for="ownership-product">Select product</label>
        <select id="ownership-product" name="productId" required>
          ${renderProductOptions()}
        </select>

        <label for="ownership-recipient">Recipient email</label>
        <input
          id="ownership-recipient"
          name="recipientEmail"
          type="email"
          placeholder="recipient@example.com"
          autocomplete="email"
          required
        />

        <label for="ownership-message">Message <span>(Optional)</span></label>
        <textarea
          id="ownership-message"
          name="message"
          rows="3"
          maxlength="500"
          placeholder="Add a message for the recipient..."
        ></textarea>

        <div class="ownership-form-note">
          <span>ⓘ</span>
          <p>The recipient must have a registered and verified ProofPath account. The request expires after 7 days.</p>
        </div>

        <p class="ownership-form-error" id="ownership-form-error" role="alert" hidden></p>

        <div class="ownership-modal-actions">
          <button type="button" class="ownership-button ownership-button-ghost" data-action="close-modal">Cancel</button>
          <button type="submit" class="ownership-button ownership-button-primary" id="ownership-submit">
            Send request
          </button>
        </div>

      </form>
    </section>
  </div>
`;

const renderDetailsModal = () => `
  <div class="ownership-modal-backdrop" id="ownership-details-modal" hidden>
    <section
      class="ownership-modal ownership-details-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ownership-details-title"
    >
      <div class="ownership-modal-header">
        <div>
          <span class="ownership-eyebrow">TRANSFER INFORMATION</span>
          <h2 id="ownership-details-title">Transfer details</h2>
        </div>
        <button type="button" class="ownership-modal-close" data-action="close-details" aria-label="Close">×</button>
      </div>
      <div id="ownership-details-content"></div>
    </section>
  </div>
`;

const renderDetailsContent = (transfer) => `
  <div class="ownership-detail-content">

    <div class="ownership-detail-product">
      <div class="ownership-product-symbol">
        ${escapeHTML(getProductInitials(transfer.productName))}
      </div>
      <div>
        <h3>${escapeHTML(transfer.productName)}</h3>
        <p>${escapeHTML([transfer.productBrand, transfer.productModel].filter(Boolean).join(" · "))}</p>
      </div>
    </div>

    <div class="ownership-detail-status">
      <span class="ownership-status ownership-status-${getStatusClass(transfer.status)}">
        ${escapeHTML(getStatusLabel(transfer.status))}
      </span>
    </div>

    <div class="ownership-detail-grid">
      <div><span>Transfer ID</span><strong>${escapeHTML(transfer.id)}</strong></div>
      <div><span>Created</span><strong>${formatDate(transfer.createdAt)}</strong></div>
      <div><span>Expires</span><strong>${formatDate(transfer.expiresAt)}</strong></div>
      <div><span>Last updated</span><strong>${formatDate(transfer.updatedAt)}</strong></div>
      <div><span>Previous owner</span><strong>${escapeHTML(transfer.fromUserName)}<small>${escapeHTML(transfer.fromUserEmail)}</small></strong></div>
      <div><span>New owner</span><strong>${escapeHTML(transfer.toUserName)}<small>${escapeHTML(transfer.toUserEmail)}</small></strong></div>
    </div>

    ${
      transfer.message
        ? `<div class="ownership-detail-message"><span>Message</span><p>${escapeHTML(transfer.message)}</p></div>`
        : ""
    }

    ${
      transfer.rejectionReason
        ? `<div class="ownership-detail-message"><span>Rejection reason</span><p>${escapeHTML(transfer.rejectionReason)}</p></div>`
        : ""
    }

    <div class="ownership-detail-timeline">
      <h3>Transfer timeline</h3>
      ${[
        ["Request created", transfer.createdAt],
        ["Owner approved", transfer.approvedAt],
        ["Recipient accepted", transfer.acceptedAt],
        ["Completed", transfer.completedAt],
        ["Rejected", transfer.rejectedAt],
        ["Cancelled", transfer.cancelledAt],
      ]
        .filter(([, date]) => date)
        .map(
          ([label, date]) => `
            <div class="ownership-timeline-item">
              <span class="ownership-timeline-dot"></span>
              <div><strong>${label}</strong><small>${formatDate(date)}</small></div>
            </div>
          `,
        )
        .join("")}
    </div>

  </div>
`;

const renderTabs = () => `
  <div class="ownership-tabs" role="tablist" aria-label="Transfer categories">
    ${[
      ["all", "All transfers"],
      ["incoming", "Incoming"],
      ["outgoing", "Outgoing"],
      ["history", "History"],
    ]
      .map(
        ([value, label]) => `
          <button
            type="button"
            class="ownership-tab ${pageState.activeTab === value ? "is-active" : ""}"
            data-tab="${value}"
            role="tab"
            aria-selected="${pageState.activeTab === value}"
          >
            ${label}
          </button>
        `,
      )
      .join("")}
  </div>
`;

const renderDashboard = () => {
  const stats = getTransferStats();

  return `
    <div class="ownership-page">

      <header class="ownership-page-header">
        <div class="ownership-heading-content">
          <span class="ownership-eyebrow">PRODUCT MANAGEMENT</span>
          <h1>Ownership Transfer</h1>
          <p>Manage product ownership changes and keep every transfer documented.</p>
        </div>

        <button
          type="button"
          class="ownership-button ownership-button-primary ownership-create-button"
          data-action="open-create"
        >
          <span>＋</span> New transfer
        </button>
      </header>

      ${renderStats(stats)}

      <section class="ownership-content-section">

        <div class="ownership-section-heading">
          <div>
            <h2>Transfer activity</h2>
            <p>Review incoming and outgoing product ownership requests.</p>
          </div>
        </div>

        ${renderTabs()}

        <div class="ownership-toolbar">
          <div class="ownership-search">
            <span>⌕</span>
            <input
              type="search"
              id="ownership-search"
              placeholder="Search product, person or transfer ID..."
              value="${escapeHTML(pageState.search)}"
              aria-label="Search transfers"
            />
          </div>

          <select id="ownership-status-filter" aria-label="Filter by status">
            <option value="all" ${pageState.status === "all" ? "selected" : ""}>All statuses</option>
            ${Object.entries(TRANSFER_STATUSES)
              .map(
                ([, status]) => `
                  <option value="${status}" ${pageState.status === status ? "selected" : ""}>
                    ${getStatusLabel(status)}
                  </option>
                `,
              )
              .join("")}
          </select>
        </div>

        <div id="ownership-transfer-results" aria-live="polite">
          ${renderTransferList()}
        </div>

      </section>

      <div class="ownership-local-notice">
        <span>ⓘ</span>
        <p>Ownership transfers are simulated locally in this browser. They do not send real emails or synchronize data across devices.</p>
      </div>

      ${renderCreateModal()}
      ${renderDetailsModal()}

      <div class="ownership-toast" id="ownership-toast" role="status" aria-live="polite" hidden></div>

    </div>
  `;
};

const animatePage = () => {
  if (
    !window.gsap ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  animationContext = window.gsap.context(() => {
    window.gsap.from(".ownership-page-header", {
      y: 14,
      opacity: 0,
      duration: 0.45,
      ease: "power2.out",
    });

    window.gsap.from(".ownership-stat-card", {
      y: 16,
      opacity: 0,
      duration: 0.4,
      stagger: 0.07,
      delay: 0.12,
      ease: "power2.out",
    });

    window.gsap.from(".ownership-content-section", {
      y: 18,
      opacity: 0,
      duration: 0.45,
      delay: 0.2,
      ease: "power2.out",
    });
  }, pageRoot);
};

const showToast = (message, type = "success") => {
  const toast = pageRoot?.querySelector("#ownership-toast");

  if (!toast) return;

  toast.textContent = message;
  toast.className = `ownership-toast is-visible is-${type}`;
  toast.hidden = false;

  if (
    window.gsap &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    window.gsap.fromTo(
      toast,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.25 },
    );
  }

  window.clearTimeout(showToast.timeout);

  showToast.timeout = window.setTimeout(() => {
    if (!toast.isConnected) return;

    toast.classList.remove("is-visible");
    toast.hidden = true;
  }, 3500);
};

const showModal = (selector) => {
  const modal = pageRoot?.querySelector(selector);

  if (!modal) return;

  modal.hidden = false;
  document.body.classList.add("ownership-modal-open");

  if (
    window.gsap &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    window.gsap.fromTo(
      modal.querySelector(".ownership-modal"),
      { y: 16, opacity: 0, scale: 0.98 },
      { y: 0, opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" },
    );
  }

  modal.querySelector("input, select, button")?.focus();
};

const hideModal = (selector) => {
  const modal = pageRoot?.querySelector(selector);

  if (!modal) return;

  modal.hidden = true;

  if (
    !pageRoot.querySelector(
      "#ownership-create-modal:not([hidden]), #ownership-details-modal:not([hidden])",
    )
  ) {
    document.body.classList.remove("ownership-modal-open");
  }
};

const refreshPageData = () => {
  pageState.products = getProducts();
  pageState.transfers = getTransferHistory();
};

const refreshTransferList = () => {
  const results = pageRoot?.querySelector("#ownership-transfer-results");

  if (!results) return;

  results.innerHTML = renderTransferList();

  if (
    window.gsap &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    window.gsap.from(".ownership-transfer-card", {
      y: 10,
      opacity: 0,
      duration: 0.3,
      stagger: 0.05,
    });
  }
};

const refreshDashboard = () => {
  refreshPageData();

  const dashboard = pageRoot?.querySelector(".ownership-page");

  if (!dashboard) return;

  const newMarkup = renderDashboard();
  const temporary = document.createElement("div");

  temporary.innerHTML = newMarkup;

  dashboard.replaceWith(temporary.firstElementChild);

  pageRoot = document.querySelector(".ownership-page");
};

const showFormError = (message) => {
  const error = pageRoot?.querySelector("#ownership-form-error");

  if (!error) return;

  error.textContent = message;
  error.hidden = false;
};

const handleCreateTransfer = (form) => {
  const submitButton = form.querySelector("#ownership-submit");
  const error = pageRoot.querySelector("#ownership-form-error");

  error.hidden = true;
  submitButton.disabled = true;
  submitButton.textContent = "Sending...";

  try {
    const formData = new FormData(form);

    createTransferRequest({
      productId: formData.get("productId"),
      recipientEmail: formData.get("recipientEmail"),
      message: formData.get("message"),
    });

    hideModal("#ownership-create-modal");
    showToast("Transfer request created successfully.");

    pageState.activeTab = "outgoing";
    pageState.status = "all";
    pageState.search = "";

    refreshDashboard();
  } catch (error) {
    showFormError(error.message || "Unable to create transfer request.");
    submitButton.disabled = false;
    submitButton.textContent = "Send request";
  }
};

const handleTransferAction = async (action, transferId) => {
  const transfer = pageState.transfers.find((item) => item.id === transferId);

  if (!transfer) {
    showToast("Transfer request not found.", "error");
    return;
  }

  try {
    if (action === "approve") {
      if (!window.confirm("Approve this ownership transfer request?")) return;

      approveTransferRequest(transferId);
      showToast("Request approved. It is now awaiting recipient acceptance.");
    }

    if (action === "cancel") {
      if (!window.confirm("Are you sure you want to cancel this transfer?"))
        return;

      cancelTransferRequest(transferId);
      showToast("Transfer request cancelled.");
    }

    if (action === "accept") {
      if (
        !window.confirm(
          "Accept ownership of this product? This will transfer the product and associated local records to your account.",
        )
      )
        return;

      const button = pageRoot.querySelector(
        `[data-action="accept"][data-id="${CSS.escape(transferId)}"]`,
      );

      if (button) {
        button.disabled = true;
        button.textContent = "Processing...";
      }

      await acceptTransferRequest(transferId);
      showToast("Product ownership transferred successfully.");
    }

    if (action === "reject") {
      const reason = window.prompt(
        "Optional: Enter a reason for rejecting this transfer.",
        "",
      );

      if (reason === null) return;

      rejectTransferRequest(transferId, reason);
      showToast("Transfer request rejected.");
    }

    refreshDashboard();
  } catch (error) {
    showToast(error.message || "Unable to complete this action.", "error");
    refreshDashboard();
  }
};

const handleDetails = (transferId) => {
  const transfer = pageState.transfers.find((item) => item.id === transferId);

  if (!transfer) {
    showToast("Transfer details could not be found.", "error");
    return;
  }

  const content = pageRoot.querySelector("#ownership-details-content");

  content.innerHTML = renderDetailsContent(transfer);

  showModal("#ownership-details-modal");
};

const handleClick = async (event) => {
  const tab = event.target.closest("[data-tab]");

  if (tab) {
    pageState.activeTab = tab.dataset.tab;

    pageRoot.querySelectorAll("[data-tab]").forEach((button) => {
      const active = button.dataset.tab === pageState.activeTab;

      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });

    refreshTransferList();
    return;
  }

  const actionButton = event.target.closest("[data-action]");

  if (!actionButton) return;

  const { action, id } = actionButton.dataset;

  if (action === "open-create") {
    const form = pageRoot.querySelector("#ownership-create-form");
    form?.reset();

    const error = pageRoot.querySelector("#ownership-form-error");

    if (error) error.hidden = true;

    showModal("#ownership-create-modal");
    return;
  }

  if (action === "close-modal") {
    hideModal("#ownership-create-modal");
    return;
  }

  if (action === "close-details") {
    hideModal("#ownership-details-modal");
    return;
  }

  if (action === "details") {
    handleDetails(id);
    return;
  }

  if (["approve", "accept", "reject", "cancel"].includes(action)) {
    actionButton.disabled = true;
    await handleTransferAction(action, id);
  }
};

const handleInput = (event) => {
  if (event.target.id === "ownership-search") {
    pageState.search = event.target.value;
    refreshTransferList();
  }

  if (event.target.id === "ownership-status-filter") {
    pageState.status = event.target.value;
    refreshTransferList();
  }
};

export const renderOwnershipPage = () => {
  return `
    <div class="app-layout">

      ${renderSidebar()}

      <div class="app-main">

        ${renderHeader()}

        <main
          class="app-content ownership-content"
          id="app-page-content"
          tabindex="-1"
        >
          ${renderDashboard()}
        </main>

      </div>

    </div>
  `;
};

export const initializeOwnershipPage = () => {
  const cleanupSidebar = initializeSidebar();
  const cleanupHeader = initializeHeader();

  pageRoot = document.querySelector(".ownership-page");

  if (!pageRoot) {
    cleanupSidebar?.();
    cleanupHeader?.();
    return;
  }

  pageController = new AbortController();

  pageState = {
    activeTab: "all",
    search: "",
    status: "all",
    products: getProducts(),
    transfers: getTransferHistory(),
    userId: null,
    loading: false,
  };

  const initialize = async () => {
    pageState.userId = await getCurrentUserId();

    if (!pageRoot?.isConnected) return;

    pageRoot.addEventListener("click", handleClick, {
      signal: pageController.signal,
    });

    pageRoot.addEventListener("input", handleInput, {
      signal: pageController.signal,
    });

    pageRoot.addEventListener("change", handleInput, {
      signal: pageController.signal,
    });

    pageRoot.addEventListener(
      "submit",
      (event) => {
        if (event.target.id !== "ownership-create-form") return;

        event.preventDefault();
        handleCreateTransfer(event.target);
      },
      { signal: pageController.signal },
    );

    pageRoot.addEventListener(
      "click",
      (event) => {
        if (event.target.classList.contains("ownership-modal-backdrop")) {
          hideModal(`#${event.target.id}`);
        }
      },
      { signal: pageController.signal },
    );

    pageRoot.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;

        hideModal("#ownership-create-modal");
        hideModal("#ownership-details-modal");
      },
      { signal: pageController.signal },
    );

    animatePage();
  };

  initialize().catch((error) => {
    console.error("Ownership page initialization failed:", error);
    showToast(error.message || "Unable to load ownership transfers.", "error");
  });
  
  return () => {
    pageController?.abort();
    animationContext?.revert();

    window.clearTimeout(showToast.timeout);

    document.body.classList.remove("ownership-modal-open");

    cleanupSidebar?.();
    cleanupHeader?.();

    pageController = null;
    pageRoot = null;
    animationContext = null;
  };
};
