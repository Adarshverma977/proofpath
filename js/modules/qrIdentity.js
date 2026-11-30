import { getItem, setItem } from "../storage/localStorage.js";
import { getCurrentUser } from "../auth/sessionService.js";
import { getProductById } from "./products.js";

const QR_IDENTITIES_KEY = "qr-identities";

export class QRIdentityError extends Error {
  constructor(message) {
    super(message);
    this.name = "QRIdentityError";
  }
}

const normalizeToken = (token) =>
  typeof token === "string" ? token.trim() : "";

const getAuthenticatedUser = () => {
  const user = getCurrentUser();

  if (!user?.id) {
    throw new QRIdentityError("Authentication is required.");
  }

  return user;
};

const getStoredIdentities = () => {
  const identities = getItem(QR_IDENTITIES_KEY, []);

  if (!Array.isArray(identities)) {
    throw new QRIdentityError("Stored QR identities are invalid.");
  }

  return identities;
};

const saveIdentities = (identities) => {
  if (!setItem(QR_IDENTITIES_KEY, identities)) {
    throw new QRIdentityError("Unable to save QR identity.");
  }

  return identities;
};

const generateToken = () => {
  if (!globalThis.crypto?.getRandomValues) {
    throw new QRIdentityError(
      "Secure token generation is not supported in this browser.",
    );
  }

  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);

  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

const generateIdentityId = () => {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `qr_${generateToken()}`;
};

const getUserIdentities = (userId) =>
  getStoredIdentities().filter((identity) => identity.ownerId === userId);

const getOwnedProduct = (productId) => {
  if (typeof productId !== "string" || !productId.trim()) {
    throw new QRIdentityError("A valid product ID is required.");
  }

  const product = getProductById(productId);

  if (!product) {
    throw new QRIdentityError(
      "Product not found or does not belong to your account.",
    );
  }

  return product;
};

const createVerificationPath = (token) =>
  `#/verify/${encodeURIComponent(token)}`;

const createIdentityRecord = (productId, ownerId) => {
  const now = new Date().toISOString();

  return {
    id: generateIdentityId(),
    token: generateToken(),
    productId,
    ownerId,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    revokedAt: null,
    revocationReason: null,
  };
};

const revokeIdentity = (identity, reason, now) => ({
  ...identity,
  isActive: false,
  updatedAt: now,
  revokedAt: now,
  revocationReason: reason,
});

export const createProductIdentity = (productId) => {
  const user = getAuthenticatedUser();
  const product = getOwnedProduct(productId);
  const identities = getStoredIdentities();

  const existing = identities.find(
    (identity) =>
      identity.productId === product.id &&
      identity.ownerId === user.id &&
      identity.isActive,
  );

  if (existing) {
    return existing;
  }

  const identity = createIdentityRecord(product.id, user.id);

  saveIdentities([...identities, identity]);

  return identity;
};

export const regenerateProductIdentity = (productId) => {
  const user = getAuthenticatedUser();
  const product = getOwnedProduct(productId);
  const identities = getStoredIdentities();

  const now = new Date().toISOString();

  const updatedIdentities = identities.map((identity) => {
    if (
      identity.productId === product.id &&
      identity.ownerId === user.id &&
      identity.isActive
    ) {
      return revokeIdentity(identity, "regenerated", now);
    }

    return identity;
  });

  const newIdentity = createIdentityRecord(product.id, user.id);

  updatedIdentities.push(newIdentity);

  saveIdentities(updatedIdentities);

  return newIdentity;
};

export const getProductIdentity = (productId) => {
  const user = getAuthenticatedUser();

  return (
    getUserIdentities(user.id).find(
      (identity) => identity.productId === productId && identity.isActive,
    ) || null
  );
};

export const getProductIdentityHistory = (productId) => {
  const user = getAuthenticatedUser();

  getOwnedProduct(productId);

  return getUserIdentities(user.id)
    .filter((identity) => identity.productId === productId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export const getProductIdentityByToken = (token) => {
  const normalizedToken = normalizeToken(token);

  if (!normalizedToken) return null;

  const user = getAuthenticatedUser();

  return (
    getUserIdentities(user.id).find(
      (identity) => identity.token === normalizedToken && identity.isActive,
    ) || null
  );
};

export const getPublicProductIdentity = (token) => {
  const identity = getProductIdentityByToken(token);

  if (!identity) return null;

  const product = getOwnedProduct(identity.productId);

  return {
    productId: product.id,
    name: product.name || "",
    brand: product.brand || "",
    model: product.model || "",
    category: product.category || "",
    serialNumber: product.serialNumber || "",
    identityCreatedAt: identity.createdAt,
    verificationType: "local-product-match",
  };
};

export const verifyProductIdentity = (token) => {
  const normalizedToken = normalizeToken(token);

  if (!normalizedToken) {
    return { status: "invalid", product: null };
  }

  const identity = getStoredIdentities().find(
    (item) => item.token === normalizedToken,
  );

  if (!identity) {
    return { status: "invalid", product: null };
  }

  if (!identity.isActive) {
    return {
      status: "revoked",
      product: null,
      revokedAt: identity.revokedAt || identity.updatedAt,
      revocationReason: identity.revocationReason || "revoked",
    };
  }

  const user = getCurrentUser();

  if (!user?.id || user.id !== identity.ownerId) {
    return { status: "unavailable", product: null };
  }

  let product;

  try {
    product = getOwnedProduct(identity.productId);
  } catch {
    return { status: "unavailable", product: null };
  }

  return {
    status: "valid",
    product: {
      productId: product.id,
      name: product.name || "",
      brand: product.brand || "",
      model: product.model || "",
      category: product.category || "",
      identityCreatedAt: identity.createdAt,
      verificationType: "local-product-match",
    },
  };
};

export const getProductVerificationPath = (productId) => {
  const identity = getProductIdentity(productId);

  if (!identity) return null;

  return createVerificationPath(identity.token);
};

export const revokeProductIdentity = (productId) => {
  const user = getAuthenticatedUser();

  getOwnedProduct(productId);

  const identities = getStoredIdentities();

  const identity = identities.find(
    (item) =>
      item.productId === productId && item.ownerId === user.id && item.isActive,
  );

  if (!identity) return false;

  const now = new Date().toISOString();

  const updatedIdentities = identities.map((item) => {
    if (item.id !== identity.id) return item;

    return revokeIdentity(item, "manually-revoked", now);
  });

  saveIdentities(updatedIdentities);

  return true;
};

export const getProductIdentityStats = () => {
  const user = getAuthenticatedUser();
  const identities = getUserIdentities(user.id);

  return {
    total: identities.length,
    active: identities.filter((item) => item.isActive).length,
    revoked: identities.filter((item) => !item.isActive).length,
  };
};
