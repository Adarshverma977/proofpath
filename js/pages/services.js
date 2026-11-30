import { renderSidebar, initializeSidebar } from "../components/sidebar.js";
import { renderHeader, initializeHeader } from "../components/header.js";

import {
  addServiceRecord,
  getServiceRecords,
  getServiceRecordById,
  getServiceStats,
  getServiceTypes,
  getServiceTypeLabel,
  getServiceConditions,
  getServiceConditionLabel,
  updateServiceRecord,
  deleteServiceRecord,
  ServiceValidationError,
} from "../modules/services.js";

import { getProducts } from "../modules/products.js";
import { getCurrentUser } from "../auth/sessionService.js";

import {
  saveFile,
  getFile,
  createFileURL,
  revokeFileURL,
  deleteFile,
} from "../storage/indexedDB.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_DOCUMENTS = 10;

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

const getCurrentUserId = () => getCurrentUser()?.id || null;

const getLocalDateString = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

const formatDateTime = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const formatCurrency = (value) => {
  if (value === null || value === undefined || value === "") {
    return "Not specified";
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
};

const icon = (name, size = 18) => {
  const paths = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    package:
      '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    wrench:
      '<path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2 2.7-3.7Z"/>',
    calendar:
      '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    upload:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v5m4-5v5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z"/>',
    arrow: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/>',
    rupee: '<path d="M6 4h12M6 8h12M6 12h6a4 4 0 0 0 0-8M6 12l9 9"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    download:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    "check-circle": '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
  };

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      ${paths[name] || paths.file}
    </svg>
  `;
};

const renderStatCard = (label, value, iconName, modifier) => `
  <article class="service-stat-card">
    <div class="service-stat-icon ${modifier}">
      ${icon(iconName, 21)}
    </div>
    <div>
      <span>${escapeHTML(label)}</span>
      <strong>${value}</strong>
    </div>
  </article>
`;

const renderServiceCard = (service) => `
  <article class="service-card" data-service-id="${escapeHTML(service.id)}">
    <div class="service-card-top">
      <div class="service-card-type">
        <span class="service-type-icon">${icon("wrench", 19)}</span>
        <span>${escapeHTML(getServiceTypeLabel(service.serviceType))}</span>
      </div>
      <time>${formatDate(service.serviceDate)}</time>
    </div>

    <div class="service-card-product">
      <div class="service-product-icon">${icon("package", 23)}</div>
      <div>
        <h3>${escapeHTML(service.productName || "Unknown product")}</h3>
        <p>
          ${escapeHTML(service.productBrand || "")}
          ${escapeHTML(service.productModel || "")}
        </p>
      </div>
    </div>

    <p class="service-card-description">
      ${escapeHTML(service.description)}
    </p>

    <div class="service-card-meta">
      <div>
        <span>Service center</span>
        <strong>${escapeHTML(service.serviceCenter || "Not specified")}</strong>
      </div>
      <div>
        <span>Service cost</span>
        <strong>${formatCurrency(service.cost)}</strong>
      </div>
    </div>

    <div class="service-card-footer">
      <span class="service-attachment-count">
        ${icon("file", 14)}
        ${(service.documentIds || []).length} receipts
      </span>

      ${
        service.warrantyCovered
          ? `<span class="service-coverage-badge">${icon("shield", 14)} Warranty covered</span>`
          : ""
      }

      <button
        class="service-details-button"
        type="button"
        data-action="details"
        data-id="${escapeHTML(service.id)}"
      >
        View details ${icon("arrow", 15)}
      </button>
    </div>
  </article>
`;

const renderEmptyState = (hasFilters) => `
  <div class="service-empty-state">
    <div class="service-empty-icon">${icon("wrench", 28)}</div>
    <h3>${hasFilters ? "No matching service records" : "No service history yet"}</h3>
    <p>
      ${
        hasFilters
          ? "Try changing your search or filters."
          : "Keep track of repairs, maintenance and inspections for your registered products."
      }
    </p>
    ${
      hasFilters
        ? `<button class="btn btn-secondary" type="button" data-action="clear-filters">Clear filters</button>`
        : `<button class="btn btn-primary" type="button" data-action="open-create">${icon("plus", 16)} Add service record</button>`
    }
  </div>
`;

const renderServiceDetails = (service) => `
  <div class="service-detail-overlay" data-action="close-details">
    <section
      class="service-detail-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-detail-title"
    >
      <div class="service-detail-header">
        <div>
          <span class="service-eyebrow">SERVICE HISTORY</span>
          <h2 id="service-detail-title">Service details</h2>
        </div>
        <button class="service-icon-button" type="button" data-action="close-details" aria-label="Close details">
          ${icon("close", 19)}
        </button>
      </div>

      <div class="service-detail-body">
        <div class="service-detail-summary">
          <span class="service-detail-type">${escapeHTML(getServiceTypeLabel(service.serviceType))}</span>
          <h3>${escapeHTML(service.productName)}</h3>
          <p>${escapeHTML(service.productBrand || "")} ${escapeHTML(service.productModel || "")}</p>
        </div>

        <section class="service-detail-section">
          <h3>Service information</h3>
          <div class="service-detail-grid">
            <div><span>Service date</span><strong>${formatDate(service.serviceDate)}</strong></div>
            <div><span>Service type</span><strong>${escapeHTML(getServiceTypeLabel(service.serviceType))}</strong></div>
            <div><span>Service center</span><strong>${escapeHTML(service.serviceCenter || "Not specified")}</strong></div>
            <div><span>Technician</span><strong>${escapeHTML(service.technician || "Not specified")}</strong></div>
            <div><span>Service cost</span><strong>${formatCurrency(service.cost)}</strong></div>
            <div><span>Reference number</span><strong>${escapeHTML(service.referenceNumber || "Not specified")}</strong></div>
            <div><span>Condition</span><strong>${escapeHTML(getServiceConditionLabel(service.condition))}</strong></div>
            <div><span>Warranty coverage</span><strong>${service.warrantyCovered ? "Marked as covered" : "Not marked as covered"}</strong></div>
          </div>
        </section>

        <section class="service-detail-section">
          <h3>Service description</h3>
          <p class="service-detail-description">${escapeHTML(service.description)}</p>
        </section>

        ${
          service.notes
            ? `<section class="service-detail-section"><h3>Additional notes</h3><p class="service-detail-description">${escapeHTML(service.notes)}</p></section>`
            : ""
        }

        <section class="service-detail-section">
          <h3>Supporting receipts and documents</h3>
          <div class="service-detail-documents" data-document-list="${escapeHTML(service.id)}">
            ${(service.documentIds || []).length} document(s) attached
          </div>
        </section>

        <div class="service-detail-timestamps">
          <span>Created: ${formatDateTime(service.createdAt)}</span>
          <span>Last updated: ${formatDateTime(service.updatedAt)}</span>
        </div>
      </div>

      <div class="service-detail-actions">
        <button class="btn btn-secondary" type="button" data-action="edit-service" data-id="${escapeHTML(service.id)}">
          ${icon("edit", 16)} Edit
        </button>
        <button class="btn btn-danger" type="button" data-action="delete-service" data-id="${escapeHTML(service.id)}">
          ${icon("trash", 16)} Delete
        </button>
      </div>
    </section>
  </div>
`;

const renderServiceForm = () => `
  <div class="service-form-overlay" id="service-form-overlay" hidden>
    <section
      class="service-form-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-form-title"
    >
      <div class="service-form-header">
        <div>
          <span class="service-eyebrow">PRODUCT CARE RECORD</span>
          <h2 id="service-form-title">Add service record</h2>
          <p>Record repair, maintenance or inspection details.</p>
        </div>
        <button class="service-icon-button" type="button" data-action="close-form" aria-label="Close form">
          ${icon("close", 19)}
        </button>
      </div>

      <form id="service-form" novalidate>
        <input type="hidden" name="serviceId">

        <div class="service-form-grid">
          <div class="service-form-field full-width">
            <label for="service-product">Registered product <span>*</span></label>
            <select id="service-product" name="productId" required>
              <option value="">Choose a product</option>
              ${getProducts()
                .map(
                  (product) => `
                <option value="${escapeHTML(product.id)}">
                  ${escapeHTML(product.name)} – ${escapeHTML(product.brand)}
                </option>
              `,
                )
                .join("")}
            </select>
            <small class="service-field-error" data-error="productId"></small>
          </div>

          <div class="service-form-field">
            <label for="service-type">Service type <span>*</span></label>
            <select id="service-type" name="serviceType" required>
              <option value="">Select type</option>
              ${getServiceTypes()
                .map(
                  (type) => `
                <option value="${escapeHTML(type)}">${escapeHTML(getServiceTypeLabel(type))}</option>
              `,
                )
                .join("")}
            </select>
            <small class="service-field-error" data-error="serviceType"></small>
          </div>

          <div class="service-form-field">
            <label for="service-date">Service date <span>*</span></label>
            <input id="service-date" type="date" name="serviceDate" max="${getLocalDateString()}" required>
            <small class="service-field-error" data-error="serviceDate"></small>
          </div>

          <div class="service-form-field full-width">
            <label for="service-center">Service center</label>
            <input id="service-center" name="serviceCenter" maxlength="120" placeholder="Enter service center name">
            <small class="service-field-error" data-error="serviceCenter"></small>
          </div>

          <div class="service-form-field">
            <label for="service-technician">Technician</label>
            <input id="service-technician" name="technician" maxlength="100" placeholder="Technician name">
            <small class="service-field-error" data-error="technician"></small>
          </div>

          <div class="service-form-field">
            <label for="service-reference">Reference number</label>
            <input id="service-reference" name="referenceNumber" maxlength="100" placeholder="Invoice or job number">
            <small class="service-field-error" data-error="referenceNumber"></small>
          </div>

          <div class="service-form-field">
            <label for="service-cost">Service cost (INR)</label>
            <input id="service-cost" type="number" name="cost" min="0" step="0.01" placeholder="Enter cost">
            <small class="service-field-error" data-error="cost"></small>
          </div>

          <div class="service-form-field">
            <label for="service-condition">Product condition</label>
            <select id="service-condition" name="condition">
              <option value="">Not specified</option>
              ${getServiceConditions()
                .map(
                  (condition) => `
                <option value="${escapeHTML(condition)}">${escapeHTML(getServiceConditionLabel(condition))}</option>
              `,
                )
                .join("")}
            </select>
            <small class="service-field-error" data-error="condition"></small>
          </div>

          <div class="service-form-field full-width">
            <label for="service-description">Service description <span>*</span></label>
            <textarea id="service-description" name="description" rows="4" maxlength="2000" placeholder="Describe the repair, maintenance or work performed..." required></textarea>
            <small class="service-field-error" data-error="description"></small>
          </div>

          <div class="service-form-field full-width">
            <label for="service-notes">Additional notes</label>
            <textarea id="service-notes" name="notes" rows="3" maxlength="1000" placeholder="Add any additional information..."></textarea>
            <small class="service-field-error" data-error="notes"></small>
          </div>

          <div class="service-form-field full-width">
            <label class="service-checkbox-field">
              <input type="checkbox" name="warrantyCovered" value="true">
              <span>Mark this service as warranty-covered</span>
            </label>
            <p class="service-field-hint">This is a manually recorded detail and is not independently verified.</p>
          </div>

          <div class="service-form-field full-width">
            <label for="service-documents">Receipts and supporting documents <span class="optional-label">(Optional, up to 10)</span></label>
            <label class="service-upload-zone" for="service-documents">
              ${icon("upload", 25)}
              <strong>Choose files</strong>
              <span>PDF, JPG, PNG, WEBP or DOC · Maximum 10 MB each</span>
              <input id="service-documents" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx">
            </label>
            <div class="service-selected-files" id="service-selected-files"></div>
            <small class="service-field-error" data-error="documentIds"></small>
          </div>
        </div>

        <div class="service-form-footer">
          <button class="btn btn-secondary" type="button" data-action="close-form">Cancel</button>
          <button class="btn btn-primary" type="submit" id="service-submit-button">
            ${icon("check", 16)} Save record
          </button>
        </div>
      </form>
    </section>
  </div>
`;

const renderServicesContent = () => {
  const stats = getServiceStats();

  return `
    <div class="services-page">
      <div class="services-breadcrumb">
        <a href="#/dashboard">Dashboard</a>
        <span>/</span>
        <span>Service history</span>
      </div>

      <div class="services-heading">
        <div>
          <span class="service-eyebrow">PRODUCT CARE</span>
          <h1>Service history</h1>
          <p>Keep every repair, maintenance and inspection record organized.</p>
        </div>
        <button class="btn btn-primary" type="button" data-action="open-create">
          ${icon("plus", 17)} Add service record
        </button>
      </div>

      <section class="service-stats" aria-label="Service statistics">
        ${renderStatCard("Total services", stats.totalServices, "wrench", "is-total")}
        ${renderStatCard("Repairs", stats.repairs, "package", "is-repair")}
        ${renderStatCard("Maintenance", stats.maintenance, "check-circle", "is-maintenance")}
        ${renderStatCard("Warranty covered", stats.warrantyCovered, "shield", "is-covered")}
        ${renderStatCard("Total service cost", formatCurrency(stats.totalCost), "rupee", "is-cost")}
      </section>

      <section class="services-toolbar">
        <label class="services-search">
          ${icon("search", 18)}
          <input id="services-search" type="search" placeholder="Search product, service center or reference..." aria-label="Search service records">
        </label>

        <div class="services-filters">
          <select id="services-product-filter" aria-label="Filter by product">
            <option value="all">All products</option>
            ${getProducts()
              .map(
                (product) => `
              <option value="${escapeHTML(product.id)}">${escapeHTML(product.name)}</option>
            `,
              )
              .join("")}
          </select>

          <select id="services-type-filter" aria-label="Filter by service type">
            <option value="all">All service types</option>
            ${getServiceTypes()
              .map(
                (type) => `
              <option value="${escapeHTML(type)}">${escapeHTML(getServiceTypeLabel(type))}</option>
            `,
              )
              .join("")}
          </select>

          <select id="services-sort" aria-label="Sort service records">
            <option value="recent">Most recent</option>
            <option value="oldest">Oldest first</option>
            <option value="cost-high">Highest cost</option>
            <option value="cost-low">Lowest cost</option>
            <option value="product-asc">Product A–Z</option>
          </select>
        </div>
      </section>

      <div class="services-results-header">
        <div>
          <h2>Your service records</h2>
          <p id="services-result-count">${stats.totalServices} records</p>
        </div>
      </div>

      <section class="services-grid" id="services-grid" aria-live="polite"></section>

      <div id="service-detail-root"></div>
      ${renderServiceForm()}
      <div class="services-feedback" id="services-feedback" aria-live="polite"></div>
    </div>
  `;
};

const renderFeedback = (root, message, type = "success") => {
  const feedback = root.querySelector("#services-feedback");

  if (!feedback) return;

  feedback.innerHTML = `
    <div class="service-feedback-message is-${type}">
      ${escapeHTML(message)}
    </div>
  `;

  window.clearTimeout(feedback._timeout);

  feedback._timeout = window.setTimeout(() => {
    feedback.innerHTML = "";
  }, 4000);
};

const initializeServicesInteractions = () => {
  const root = document.getElementById("app-page-content");

  if (!root) return () => {};

  const controller = new AbortController();
  const { signal } = controller;

  const grid = root.querySelector("#services-grid");
  const searchInput = root.querySelector("#services-search");
  const productFilter = root.querySelector("#services-product-filter");
  const typeFilter = root.querySelector("#services-type-filter");
  const sortSelect = root.querySelector("#services-sort");
  const formOverlay = root.querySelector("#service-form-overlay");
  const form = root.querySelector("#service-form");
  const fileInput = root.querySelector("#service-documents");
  const selectedFilesContainer = root.querySelector("#service-selected-files");
  const detailRoot = root.querySelector("#service-detail-root");

  let selectedFiles = [];
  let selectedService = null;
  let isSubmitting = false;
  let lastFocusedElement = null;

  const renderRecords = () => {
    const records = getServiceRecords({
      search: searchInput.value,
      productId: productFilter.value,
      serviceType: typeFilter.value,
      sort: sortSelect.value,
    });

    root.querySelector("#services-result-count").textContent =
      `${records.length} ${records.length === 1 ? "record" : "records"}`;

    if (!records.length) {
      const hasFilters =
        Boolean(searchInput.value.trim()) ||
        productFilter.value !== "all" ||
        typeFilter.value !== "all";

      grid.innerHTML = renderEmptyState(hasFilters);
      return;
    }

    grid.innerHTML = records.map(renderServiceCard).join("");
  };

  const refreshStats = () => {
    const stats = getServiceStats();

    const values = [
      stats.totalServices,
      stats.repairs,
      stats.maintenance,
      stats.warrantyCovered,
      formatCurrency(stats.totalCost),
    ];

    root
      .querySelectorAll(".service-stat-card strong")
      .forEach((element, index) => {
        element.textContent = values[index] ?? 0;
      });
  };

  const refreshPage = () => {
    refreshStats();
    renderRecords();
  };

  const clearFormErrors = () => {
    root.querySelectorAll(".service-field-error").forEach((element) => {
      element.textContent = "";
    });
  };

  const showFormErrors = (errors) => {
    clearFormErrors();

    Object.entries(errors).forEach(([field, message]) => {
      const element = root.querySelector(`[data-error="${field}"]`);

      if (element) element.textContent = message;
    });
  };

  const renderSelectedFiles = () => {
    selectedFilesContainer.innerHTML = selectedFiles
      .map(
        (file, index) => `
      <div class="service-selected-file">
        ${icon("file", 16)}
        <span>${escapeHTML(file.name)}</span>
        <button type="button" data-action="remove-file" data-index="${index}" aria-label="Remove ${escapeHTML(file.name)}">
          ${icon("close", 15)}
        </button>
      </div>
    `,
      )
      .join("");
  };

  const openForm = (service = null) => {
    lastFocusedElement = document.activeElement;
    selectedService = service;
    selectedFiles = [];

    form.reset();
    clearFormErrors();

    form.querySelector('[name="serviceId"]').value = service?.id || "";

    const values = [
      "productId",
      "serviceType",
      "serviceDate",
      "serviceCenter",
      "technician",
      "referenceNumber",
      "cost",
      "condition",
      "description",
      "notes",
    ];

    values.forEach((field) => {
      const input = form.querySelector(`[name="${field}"]`);
      if (input) input.value = service?.[field] ?? "";
    });

    form.querySelector('[name="warrantyCovered"]').checked =
      service?.warrantyCovered === true;

    selectedFilesContainer.innerHTML = "";

    root.querySelector("#service-form-title").textContent = service
      ? "Edit service record"
      : "Add service record";

    form.querySelector("#service-submit-button").innerHTML = service
      ? `${icon("check", 16)} Save changes`
      : `${icon("check", 16)} Save record`;

    formOverlay.hidden = false;
    document.body.classList.add("service-modal-open");

    form.querySelector('[name="productId"]').focus();
  };

  const closeForm = () => {
    formOverlay.hidden = true;
    document.body.classList.remove("service-modal-open");

    form.reset();
    selectedFiles = [];
    selectedService = null;

    if (lastFocusedElement?.isConnected) {
      lastFocusedElement.focus();
    }
  };

  const closeDetails = () => {
    detailRoot.innerHTML = "";
    document.body.classList.remove("service-modal-open");
  };

  const getFileExtension = (name) => name.split(".").pop()?.toLowerCase() || "";

  const validateFiles = (files) => {
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    const allowedExtensions = [
      "pdf",
      "jpg",
      "jpeg",
      "png",
      "webp",
      "doc",
      "docx",
    ];

    for (const file of files) {
      const extension = getFileExtension(file.name);

      if (
        !allowedTypes.includes(file.type) &&
        !allowedExtensions.includes(extension)
      ) {
        throw new Error(`${file.name}: Unsupported file type.`);
      }

      if (!file.size) {
        throw new Error(`${file.name}: Empty files cannot be uploaded.`);
      }

      if (file.size > MAX_FILE_SIZE) {
        throw new Error(`${file.name}: File size cannot exceed 10 MB.`);
      }
    }
  };

  const saveServiceDocuments = async (files, service) => {
    const ownerId = getCurrentUserId();

    if (!ownerId) {
      throw new Error("Your session has expired. Please log in again.");
    }

    const uploadedIds = [];

    try {
      for (const file of files) {
        const saved = await saveFile({
          file,
          category: "service-record",
          ownerId,
          metadata: {
            purpose: "service-record",
            serviceId: service.id,
            productId: service.productId,
            productName: service.productName,
          },
        });

        uploadedIds.push(saved.id);
      }

      return uploadedIds;
    } catch (error) {
      await Promise.all(
        uploadedIds.map((id) => deleteFile(id).catch(() => false)),
      );

      throw error;
    }
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();

    if (isSubmitting) return;

    const editingService = selectedService;
    const isEditing = Boolean(editingService);
    const formData = new FormData(form);

    const data = {
      productId: formData.get("productId"),
      serviceType: formData.get("serviceType"),
      serviceDate: formData.get("serviceDate"),
      serviceCenter: formData.get("serviceCenter"),
      technician: formData.get("technician"),
      referenceNumber: formData.get("referenceNumber"),
      cost: String(formData.get("cost") ?? "").trim(),
      condition: formData.get("condition"),
      description: formData.get("description"),
      notes: formData.get("notes"),
      warrantyCovered: formData.get("warrantyCovered") === "true",
      documentIds: editingService?.documentIds || [],
    };

    if (data.cost === "") data.cost = null;

    const errors = {};

    if (!data.productId) errors.productId = "Please select a product.";
    if (!data.serviceType) errors.serviceType = "Please select a service type.";

    if (!data.serviceDate) {
      errors.serviceDate = "Service date is required.";
    } else if (data.serviceDate > getLocalDateString()) {
      errors.serviceDate = "Service date cannot be in the future.";
    }

    if (!data.description?.trim()) {
      errors.description = "Service description is required.";
    }

    if (
      data.cost !== null &&
      (!Number.isFinite(Number(data.cost)) || Number(data.cost) < 0)
    ) {
      errors.cost = "Enter a valid non-negative service cost.";
    }

    if (selectedFiles.length + data.documentIds.length > MAX_DOCUMENTS) {
      errors.documentIds = "You can attach a maximum of 10 documents.";
    }

    showFormErrors(errors);

    if (Object.keys(errors).length) return;

    isSubmitting = true;

    const submitButton = form.querySelector("#service-submit-button");
    submitButton.disabled = true;
    submitButton.textContent = isEditing ? "Saving..." : "Creating...";

    let createdServiceId = null;
    let uploadedIds = [];

    try {
      if (isEditing) {
        uploadedIds = await saveServiceDocuments(selectedFiles, editingService);

        updateServiceRecord(editingService.id, {
          ...data,
          documentIds: [...data.documentIds, ...uploadedIds],
        });

        renderFeedback(root, "Service record updated successfully.");
      } else {
        const createdService = addServiceRecord({
          ...data,
          documentIds: [],
        });

        createdServiceId = createdService.id;

        uploadedIds = await saveServiceDocuments(selectedFiles, createdService);

        if (uploadedIds.length) {
          updateServiceRecord(createdService.id, {
            documentIds: uploadedIds,
          });
        }

        renderFeedback(root, "Service record added successfully.");
      }

      closeForm();
      closeDetails();
      refreshPage();
    } catch (error) {
      await Promise.all(
        uploadedIds.map((id) => deleteFile(id).catch(() => false)),
      );

      if (createdServiceId) {
        try {
          deleteServiceRecord(createdServiceId);
        } catch (rollbackError) {
          console.error("Service record rollback failed:", rollbackError);
        }
      }

      console.error("Service record save failed:", error);

      if (error instanceof ServiceValidationError) {
        showFormErrors(error.errors);
      } else {
        renderFeedback(
          root,
          error.message || "Unable to save service record.",
          "error",
        );
      }
    } finally {
      isSubmitting = false;
      submitButton.disabled = false;

      if (!formOverlay.hidden) {
        submitButton.innerHTML = isEditing
          ? `${icon("check", 16)} Save changes`
          : `${icon("check", 16)} Save record`;
      }
    }
  };

  const openDetails = async (serviceId) => {
    const service = getServiceRecordById(serviceId);

    if (!service) {
      renderFeedback(root, "Service record could not be found.", "error");
      return;
    }

    detailRoot.innerHTML = renderServiceDetails(service);
    document.body.classList.add("service-modal-open");

    const documentContainer = detailRoot.querySelector(
      `[data-document-list="${CSS.escape(service.id)}"]`,
    );

    if (!documentContainer || !service.documentIds?.length) return;

    documentContainer.innerHTML = "";

    const ownerId = getCurrentUserId();

    for (const fileId of service.documentIds) {
      try {
        const file = await getFile(fileId);

        if (!file) continue;

        if (
          file.ownerId !== ownerId ||
          file.category !== "service-record" ||
          file.serviceId !== service.id ||
          file.productId !== service.productId
        ) {
          continue;
        }

        if (!detailRoot.contains(documentContainer)) return;

        const item = document.createElement("div");
        item.className = "service-document-item";

        const name = document.createElement("span");
        name.textContent = file.name || "Service document";

        const download = document.createElement("button");
        download.type = "button";
        download.textContent = "Download";

        download.addEventListener(
          "click",
          async () => {
            try {
              const latestFile = await getFile(fileId);

              if (
                !latestFile ||
                latestFile.ownerId !== ownerId ||
                latestFile.category !== "service-record" ||
                latestFile.serviceId !== service.id
              ) {
                throw new Error("Document is not available.");
              }

              const url = await createFileURL(fileId);
              const link = document.createElement("a");

              link.href = url;
              link.download = latestFile.name || "service-document";
              link.style.display = "none";

              document.body.appendChild(link);
              link.click();
              link.remove();

              window.setTimeout(() => revokeFileURL(fileId), 30000);
            } catch (error) {
              console.error("Service document download failed:", error);
              renderFeedback(
                root,
                "Unable to download this document.",
                "error",
              );
            }
          },
          { signal },
        );

        item.append(name, download);
        documentContainer.appendChild(item);
      } catch (error) {
        console.error("Unable to load service document:", error);
      }
    }

    if (!documentContainer.children.length) {
      documentContainer.textContent = "No accessible supporting documents.";
    }
  };

  const handleDeleteService = async (serviceId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this service record and its attached documents?",
    );

    if (!confirmed) return;

    try {
      const service = getServiceRecordById(serviceId);

      if (!service) return;

      deleteServiceRecord(serviceId);

      closeDetails();
      refreshPage();

      renderFeedback(root, "Service record deleted successfully.");

      const results = await Promise.allSettled(
        (service.documentIds || []).map((id) => deleteFile(id)),
      );

      if (results.some((result) => result.status === "rejected")) {
        console.error("Some service documents could not be deleted.");
        renderFeedback(
          root,
          "Record deleted, but some attached files could not be removed.",
          "error",
        );
      }
    } catch (error) {
      renderFeedback(root, error.message, "error");
    }
  };

  const handleEditService = (serviceId) => {
    const service = getServiceRecordById(serviceId);

    if (!service) {
      renderFeedback(root, "Service record not found.", "error");
      return;
    }

    closeDetails();
    openForm(service);
  };

  const handleAction = (event) => {
    const button = event.target.closest("[data-action]");

    if (!button || !root.contains(button)) return;

    const { action, id, index } = button.dataset;

    switch (action) {
      case "open-create":
        openForm();
        break;

      case "close-form":
        if (!isSubmitting) closeForm();
        break;

      case "close-details":
        if (
          event.target === button ||
          button.classList.contains("service-icon-button")
        ) {
          closeDetails();
        }
        break;

      case "details":
        openDetails(id);
        break;

      case "edit-service":
        handleEditService(id);
        break;

      case "delete-service":
        handleDeleteService(id);
        break;

      case "remove-file":
        if (!isSubmitting) {
          selectedFiles.splice(Number(index), 1);
          renderSelectedFiles();
        }
        break;

      case "clear-filters":
        searchInput.value = "";
        productFilter.value = "all";
        typeFilter.value = "all";
        sortSelect.value = "recent";
        renderRecords();
        break;

      default:
        break;
    }
  };

  [searchInput, productFilter, typeFilter, sortSelect].forEach((element) => {
    element.addEventListener("input", renderRecords, { signal });
    element.addEventListener("change", renderRecords, { signal });
  });

  root.addEventListener("click", handleAction, { signal });
  form.addEventListener("submit", handleFormSubmit, { signal });

  formOverlay.addEventListener(
    "click",
    (event) => {
      if (event.target === formOverlay && !isSubmitting) closeForm();
    },
    { signal },
  );

  fileInput.addEventListener(
    "change",
    () => {
      const incomingFiles = Array.from(fileInput.files || []);

      try {
        validateFiles(incomingFiles);

        const combined = [...selectedFiles, ...incomingFiles];
        const existingCount = selectedService?.documentIds?.length || 0;

        if (combined.length + existingCount > MAX_DOCUMENTS) {
          throw new Error("You can attach a maximum of 10 documents.");
        }

        selectedFiles = combined;
        renderSelectedFiles();

        root.querySelector('[data-error="documentIds"]').textContent = "";
      } catch (error) {
        renderFeedback(root, error.message, "error");
      }

      fileInput.value = "";
    },
    { signal },
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;

      if (!formOverlay.hidden && !isSubmitting) {
        closeForm();
      } else if (detailRoot.innerHTML) {
        closeDetails();
      }
    },
    { signal },
  );

  window.addEventListener("proofpath:services-updated", refreshPage, {
    signal,
  });

  refreshPage();

  return () => {
    controller.abort();
    closeDetails();

    if (!formOverlay.hidden) formOverlay.hidden = true;

    document.body.classList.remove("service-modal-open");
  };
};

export const renderServicesPage = () => `
  <div class="app-shell">
    ${renderSidebar()}

    <div class="app-main">
      ${renderHeader()}

      <main class="app-content services-content" id="app-page-content">
        ${renderServicesContent()}
      </main>
    </div>
  </div>
`;

export const initializeServicesPage = () => {
  initializeSidebar();
  initializeHeader();

  return initializeServicesInteractions();
};
