import { verifyProductIdentity } from "../modules/qrIdentity.js";

const icons = {
  shield: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
      <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/>
      <path d="m9 12 2 2 4-4"/>
    </svg>
  `,
  package: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
      <path d="m12 3 9 5-9 5-9-5 9-5Z"/>
      <path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9"/>
    </svg>
  `,
  alert: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
      <path d="M10.3 3.9 2.5 17.5A2 2 0 0 0 4.2 20.5h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>
      <path d="M12 9v4m0 3h.01"/>
    </svg>
  `,
  check: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
      <path d="m5 12 4 4L19 6"/>
    </svg>
  `,
};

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

const getVerificationToken = () => {
  const hash = window.location.hash;
  const match = hash.match(/^#\/verify\/([^/?]+)/);

  if (!match) return null;

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
};

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
};

const renderLoadingState = () => `
  <section class="verification-state verification-loading">
    <div class="verification-loader"></div>
    <span class="verification-eyebrow">PROOFPATH IDENTITY CHECK</span>
    <h1>Checking product identity</h1>
    <p>Please wait while we check the locally stored product record.</p>
  </section>
`;

const renderProductDetails = (product) => `
  <section class="verification-product-card">
    <div class="verification-product-heading">
      <span class="verification-product-icon">
        ${icons.package}
      </span>

      <div>
        <span class="verification-eyebrow">PRODUCT INFORMATION</span>
        <h2>${escapeHTML(product.name || "Unnamed product")}</h2>
      </div>
    </div>

    <div class="verification-product-grid">
      <div class="verification-detail">
        <span>Brand</span>
        <strong>${escapeHTML(product.brand || "Not available")}</strong>
      </div>

      <div class="verification-detail">
        <span>Model</span>
        <strong>${escapeHTML(product.model || "Not available")}</strong>
      </div>

      <div class="verification-detail">
        <span>Category</span>
        <strong>${escapeHTML(product.category || "Not available")}</strong>
      </div>

      <div class="verification-detail">
        <span>Product ID</span>
        <strong class="is-mono">${escapeHTML(product.productId)}</strong>
      </div>

      <div class="verification-detail verification-detail-full">
        <span>Identity created</span>
        <strong>${formatDate(product.identityCreatedAt)}</strong>
      </div>
    </div>
  </section>
`;

const renderResultState = (status, product = null) => {
  const states = {
    valid: {
      className: "is-valid",
      label: "LOCAL IDENTITY MATCH",
      title: "Product identity found",
      description:
        "The QR token matches an active product identity stored in this ProofPath browser account.",
      icon: icons.shield,
    },

    revoked: {
      className: "is-revoked",
      label: "IDENTITY REVOKED",
      title: "This identity is no longer active",
      description:
        "The product identity associated with this QR code has been revoked.",
      icon: icons.alert,
    },

    invalid: {
      className: "is-invalid",
      label: "IDENTITY NOT FOUND",
      title: "Unable to verify this QR code",
      description:
        "This token does not match any product identity stored in this browser.",
      icon: icons.alert,
    },

    unavailable: {
      className: "is-unavailable",
      label: "LOCAL DATA UNAVAILABLE",
      title: "Product details are unavailable",
      description:
        "This identity exists, but its product record is not available to the current local account. Open the original ProofPath browser account to check it.",
      icon: icons.alert,
    },
  };

  const state = states[status] || states.invalid;

  return `
    <div class="verification-result ${state.className}" id="verification-result">

      <div class="verification-result-icon">
        ${state.icon}
      </div>

      <span class="verification-eyebrow">${state.label}</span>

      <h1>${state.title}</h1>

      <p>${state.description}</p>

      ${status === "valid" && product ? renderProductDetails(product) : ""}

      <div class="verification-disclaimer">
        <span>${icons.alert}</span>
        <p>
          This is a local ProofPath identity match. It does not confirm
          manufacturer authenticity, ownership, or warranty validity.
        </p>
      </div>

      <div class="verification-footer-actions">
        <a href="#/" class="verification-home-button">
          Back to ProofPath
        </a>
      </div>
    </div>
  `;
};

export function renderVerificationPage() {
  return `
    <main class="verification-page">

      <header class="verification-header">
        <a href="#/" class="verification-brand" aria-label="ProofPath home">
          ProofPath<span>.</span>
        </a>

        <span class="verification-header-label">
          DIGITAL PRODUCT IDENTITY
        </span>
      </header>

      <div class="verification-container">

        <div class="verification-content" id="verification-content" aria-live="polite">
          ${renderLoadingState()}
        </div>

        <footer class="verification-page-footer">
          <span>ProofPath · Every product has a story.</span>
          <span>Local identity verification</span>
        </footer>

      </div>
    </main>
  `;
}

export function initializeVerificationPage() {
  const content = document.getElementById("verification-content");

  if (!content) return;

  let animationContext = null;

  const token = getVerificationToken();

  let result;

  try {
    result = token
      ? verifyProductIdentity(token)
      : { status: "invalid", product: null };
  } catch (error) {
    console.error("Product identity verification failed:", error);

    result = { status: "unavailable", product: null };
  }

  content.innerHTML = renderResultState(result.status, result.product);

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (typeof gsap !== "undefined" && !prefersReducedMotion) {
    animationContext = gsap.context(() => {
      const timeline = gsap.timeline({
        defaults: {
          ease: "power3.out",
        },
      });

      timeline
        .from(".verification-header", {
          opacity: 0,
          y: -10,
          duration: 0.4,
        })
        .from(
          "#verification-result",
          {
            opacity: 0,
            y: 18,
            duration: 0.55,
          },
          "-=0.15",
        )
        .from(
          ".verification-result-icon",
          {
            scale: 0.7,
            opacity: 0,
            duration: 0.45,
          },
          "-=0.2",
        )
        .from(
          ".verification-product-card",
          {
            opacity: 0,
            y: 14,
            duration: 0.4,
          },
          "-=0.15",
        )
        .from(
          ".verification-disclaimer, .verification-footer-actions",
          {
            opacity: 0,
            y: 8,
            duration: 0.3,
            stagger: 0.08,
          },
          "-=0.1",
        );
    });
  }

  return () => {
    animationContext?.revert();
  };
}
