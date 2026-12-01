import { getItem, setItem, STORAGE_KEYS } from "../storage/localStorage.js";

import { getCurrentUser } from "../auth/sessionService.js";
import { getUserByEmail } from "../auth/authService.js";

import { getProductById, prepareProductOwnershipTransfer } from "./products.js";

import {
  updateFilesOwnershipByProduct,
  restoreFiles,
} from "../storage/indexedDB.js";

const QR_IDENTITIES_KEY = "qr-identities";
const TRANSFER_EXPIRY_DAYS = 7;

export const TRANSFER_STATUSES = Object.freeze({
  PENDING_APPROVAL: "pending-approval",
  PENDING_ACCEPTANCE: "pending-acceptance",
  COMPLETED: "completed",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
  EXPIRED: "expired",
});

const ACTIVE_STATUSES = [
  TRANSFER_STATUSES.PENDING_APPROVAL,
  TRANSFER_STATUSES.PENDING_ACCEPTANCE,
];

export class OwnershipTransferError extends Error {
  constructor(message) {
    super(message);
    this.name = "OwnershipTransferError";
  }
}

const generateId = () => {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  if (!globalThis.crypto?.getRandomValues) {
    throw new OwnershipTransferError(
      "Secure ID generation is unavailable in this browser.",
    );
  }

  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

const getAuthenticatedUser = () => {
  const user = getCurrentUser();

  if (!user?.id) {
    throw new OwnershipTransferError("Please log in to continue.");
  }

  if (user.emailVerified !== true) {
    throw new OwnershipTransferError("Your email address must be verified.");
  }

  return user;
};

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const getStoredTransfers = () => {
  const transfers = getItem(STORAGE_KEYS.OWNERSHIP_TRANSFERS, []);

  if (!Array.isArray(transfers)) {
    throw new OwnershipTransferError(
      "Stored ownership transfer records are invalid.",
    );
  }

  return transfers;
};

const getStoredProducts = () => {
  const products = getItem(STORAGE_KEYS.PRODUCTS, []);

  if (!Array.isArray(products)) {
    throw new OwnershipTransferError("Stored product records are invalid.");
  }

  return products;
};

const getStoredServices = () => {
  const services = getItem(STORAGE_KEYS.SERVICES, []);

  if (!Array.isArray(services)) {
    throw new OwnershipTransferError("Stored service records are invalid.");
  }

  return services;
};

const getStoredQRIdentities = () => {
  const identities = getItem(QR_IDENTITIES_KEY, []);

  if (!Array.isArray(identities)) {
    throw new OwnershipTransferError("Stored QR identity records are invalid.");
  }

  return identities;
};

const saveTransfers = (transfers) => {
  if (!setItem(STORAGE_KEYS.OWNERSHIP_TRANSFERS, transfers)) {
    throw new OwnershipTransferError(
      "Unable to save ownership transfer records.",
    );
  }

  return transfers;
};

const isActiveTransfer = (transfer) =>
  ACTIVE_STATUSES.includes(transfer.status);

const getExpiryDate = () => {
  const date = new Date();

  date.setDate(date.getDate() + TRANSFER_EXPIRY_DAYS);

  return date.toISOString();
};

const expireTransfers = () => {
  const transfers = getStoredTransfers();
  const now = Date.now();

  let changed = false;

  const updatedTransfers = transfers.map((transfer) => {
    if (!isActiveTransfer(transfer)) {
      return transfer;
    }

    const expiryTime = new Date(transfer.expiresAt).getTime();

    if (Number.isFinite(expiryTime) && expiryTime > now) {
      return transfer;
    }

    changed = true;

    return {
      ...transfer,
      status: TRANSFER_STATUSES.EXPIRED,
      updatedAt: new Date().toISOString(),
    };
  });

  if (changed) {
    saveTransfers(updatedTransfers);
  }

  return updatedTransfers;
};

const getTransferIndex = (transfers, transferId) =>
  transfers.findIndex((transfer) => transfer.id === transferId);

const requireTransfer = (transfers, transferId) => {
  if (typeof transferId !== "string" || !transferId.trim()) {
    throw new OwnershipTransferError("A valid transfer ID is required.");
  }

  const index = getTransferIndex(transfers, transferId);

  if (index === -1) {
    throw new OwnershipTransferError("Transfer request not found.");
  }

  return {
    transfer: transfers[index],
    index,
  };
};

const requireActiveTransfer = (transfer) => {
  if (!isActiveTransfer(transfer)) {
    throw new OwnershipTransferError(
      "This transfer request is no longer active.",
    );
  }

  const expiryTime = new Date(transfer.expiresAt).getTime();

  if (!Number.isFinite(expiryTime) || expiryTime <= Date.now()) {
    throw new OwnershipTransferError("This transfer request has expired.");
  }
};

const requireOwner = (transfer, user) => {
  if (transfer.fromUserId !== user.id) {
    throw new OwnershipTransferError(
      "Only the current product owner can perform this action.",
    );
  }
};

const requireRecipient = (transfer, user) => {
  if (transfer.toUserId !== user.id) {
    throw new OwnershipTransferError(
      "Only the intended recipient can perform this action.",
    );
  }
};

const getTransferWithAccess = (transferId) => {
  const user = getAuthenticatedUser();
  const transfers = expireTransfers();

  const { transfer } = requireTransfer(transfers, transferId);

  if (transfer.fromUserId !== user.id && transfer.toUserId !== user.id) {
    throw new OwnershipTransferError(
      "You do not have permission to view this transfer.",
    );
  }

  return transfer;
};

const prepareServiceOwnershipTransfer = ({
  productId,
  fromUserId,
  toUserId,
}) => {
  const previousServices = getStoredServices();
  const now = new Date().toISOString();

  const updatedServices = previousServices.map((service) => {
    if (service.productId !== productId || service.userId !== fromUserId) {
      return service;
    }

    return {
      ...service,
      userId: toUserId,
      ownershipTransferredAt: now,
      updatedAt: now,
    };
  });

  return {
    previousServices,
    updatedServices,
    updatedCount: updatedServices.filter(
      (service, index) => service !== previousServices[index],
    ).length,
  };
};

const revokePreviousOwnerQRIdentities = ({
  identities,
  productId,
  previousOwnerId,
  now,
}) => {
  return identities.map((identity) => {
    if (
      identity.productId !== productId ||
      identity.ownerId !== previousOwnerId ||
      !identity.isActive
    ) {
      return identity;
    }

    return {
      ...identity,
      isActive: false,
      updatedAt: now,
      revokedAt: now,
      revocationReason: "ownership-transferred",
    };
  });
};

const persistOwnershipChanges = async ({
  updatedProducts,
  updatedServices,
  updatedIdentities,
  updatedTransfers,
  previousProducts,
  previousServices,
  previousIdentities,
  previousTransfers,
  productId,
  fromOwnerId,
  toOwnerId,
}) => {
  let fileTransfer = null;

  const previousStorage = [
    [STORAGE_KEYS.PRODUCTS, previousProducts],
    [STORAGE_KEYS.SERVICES, previousServices],
    [QR_IDENTITIES_KEY, previousIdentities],
    [STORAGE_KEYS.OWNERSHIP_TRANSFERS, previousTransfers],
  ];

  try {
    fileTransfer = await updateFilesOwnershipByProduct({
      productId,
      fromOwnerId,
      toOwnerId,
    });

    const changes = [
      [STORAGE_KEYS.PRODUCTS, updatedProducts],
      [STORAGE_KEYS.SERVICES, updatedServices],
      [QR_IDENTITIES_KEY, updatedIdentities],
      [STORAGE_KEYS.OWNERSHIP_TRANSFERS, updatedTransfers],
    ];

    for (const [key, value] of changes) {
      if (!setItem(key, value)) {
        throw new OwnershipTransferError(
          `Unable to save ownership transfer data: ${key}.`,
        );
      }
    }

    return {
      success: true,
      transferredFiles: fileTransfer.updatedCount,
    };
  } catch (error) {
    let rollbackFailed = false;

    for (const [key, previousValue] of previousStorage) {
      if (!setItem(key, previousValue)) {
        rollbackFailed = true;
      }
    }

    if (fileTransfer?.previousRecords?.length) {
      try {
        await restoreFiles(fileTransfer.previousRecords);
      } catch {
        rollbackFailed = true;
      }
    }

    if (rollbackFailed) {
      throw new OwnershipTransferError(
        "Ownership transfer failed and rollback was incomplete. Please review your local product, service, document and QR records.",
      );
    }

    throw error;
  }
};

export const createTransferRequest = ({
  productId,
  recipientEmail,
  message = "",
} = {}) => {
  const user = getAuthenticatedUser();

  if (typeof productId !== "string" || !productId.trim()) {
    throw new OwnershipTransferError("A valid product ID is required.");
  }

  const product = getProductById(productId);

  if (!product) {
    throw new OwnershipTransferError(
      "Product not found or does not belong to your account.",
    );
  }

  const email = normalizeEmail(recipientEmail);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new OwnershipTransferError(
      "Please enter a valid recipient email address.",
    );
  }

  if (email === normalizeEmail(user.email)) {
    throw new OwnershipTransferError(
      "You cannot transfer a product to your own account.",
    );
  }

  if (typeof message !== "string" || message.trim().length > 500) {
    throw new OwnershipTransferError(
      "Transfer message cannot exceed 500 characters.",
    );
  }

  const recipient = getUserByEmail(email);

  if (!recipient) {
    throw new OwnershipTransferError(
      "No registered account was found with this email address.",
    );
  }

  if (recipient.emailVerified !== true) {
    throw new OwnershipTransferError(
      "The recipient must verify their email before receiving a product.",
    );
  }

  const transfers = expireTransfers();

  const hasActiveRequest = transfers.some(
    (transfer) =>
      transfer.productId === product.id && isActiveTransfer(transfer),
  );

  if (hasActiveRequest) {
    throw new OwnershipTransferError(
      "This product already has an active transfer request.",
    );
  }

  const now = new Date().toISOString();

  const transfer = {
    id: generateId(),

    productId: product.id,
    productName: product.name,
    productBrand: product.brand,
    productModel: product.model,

    fromUserId: user.id,
    fromUserName: user.fullName,
    fromUserEmail: user.email,

    toUserId: recipient.id,
    toUserName: recipient.fullName,
    toUserEmail: recipient.email,

    message: message.trim(),

    status: TRANSFER_STATUSES.PENDING_APPROVAL,

    createdAt: now,
    updatedAt: now,
    expiresAt: getExpiryDate(),

    approvedAt: null,
    acceptedAt: null,
    rejectedAt: null,
    cancelledAt: null,
    completedAt: null,
  };

  saveTransfers([...transfers, transfer]);

  return transfer;
};

export const approveTransferRequest = (transferId) => {
  const user = getAuthenticatedUser();
  const transfers = expireTransfers();

  const { transfer, index } = requireTransfer(transfers, transferId);

  requireOwner(transfer, user);
  requireActiveTransfer(transfer);

  if (transfer.status !== TRANSFER_STATUSES.PENDING_APPROVAL) {
    throw new OwnershipTransferError(
      "This request is not awaiting owner approval.",
    );
  }

  const now = new Date().toISOString();

  const updatedTransfer = {
    ...transfer,
    status: TRANSFER_STATUSES.PENDING_ACCEPTANCE,
    approvedAt: now,
    updatedAt: now,
  };

  transfers[index] = updatedTransfer;

  saveTransfers(transfers);

  return updatedTransfer;
};

export const rejectTransferRequest = (transferId, reason = "") => {
  const user = getAuthenticatedUser();
  const transfers = expireTransfers();

  const { transfer, index } = requireTransfer(transfers, transferId);

  requireRecipient(transfer, user);
  requireActiveTransfer(transfer);

  if (transfer.status !== TRANSFER_STATUSES.PENDING_ACCEPTANCE) {
    throw new OwnershipTransferError(
      "Only an approved request can be rejected by the recipient.",
    );
  }

  if (typeof reason !== "string" || reason.trim().length > 500) {
    throw new OwnershipTransferError(
      "Rejection reason cannot exceed 500 characters.",
    );
  }

  const now = new Date().toISOString();

  const updatedTransfer = {
    ...transfer,
    status: TRANSFER_STATUSES.REJECTED,
    rejectionReason: reason.trim(),
    rejectedAt: now,
    updatedAt: now,
  };

  transfers[index] = updatedTransfer;

  saveTransfers(transfers);

  return updatedTransfer;
};

export const cancelTransferRequest = (transferId) => {
  const user = getAuthenticatedUser();
  const transfers = expireTransfers();

  const { transfer, index } = requireTransfer(transfers, transferId);

  requireOwner(transfer, user);
  requireActiveTransfer(transfer);

  const now = new Date().toISOString();

  const updatedTransfer = {
    ...transfer,
    status: TRANSFER_STATUSES.CANCELLED,
    cancelledAt: now,
    updatedAt: now,
  };

  transfers[index] = updatedTransfer;

  saveTransfers(transfers);

  return updatedTransfer;
};

export const acceptTransferRequest = async (transferId) => {
  const user = getAuthenticatedUser();
  const transfers = expireTransfers();

  const { transfer, index } = requireTransfer(transfers, transferId);

  requireRecipient(transfer, user);
  requireActiveTransfer(transfer);

  if (transfer.status !== TRANSFER_STATUSES.PENDING_ACCEPTANCE) {
    throw new OwnershipTransferError(
      "This request is not ready for acceptance.",
    );
  }

  const previousProducts = getStoredProducts();
  const previousServices = getStoredServices();
  const previousIdentities = getStoredQRIdentities();

  const { updatedProducts } = prepareProductOwnershipTransfer({
    productId: transfer.productId,
    fromUserId: transfer.fromUserId,
    toUserId: user.id,
  });

  const { updatedServices } = prepareServiceOwnershipTransfer({
    productId: transfer.productId,
    fromUserId: transfer.fromUserId,
    toUserId: user.id,
  });

  const now = new Date().toISOString();

  const updatedIdentities = revokePreviousOwnerQRIdentities({
    identities: previousIdentities,
    productId: transfer.productId,
    previousOwnerId: transfer.fromUserId,
    now,
  });

  const updatedTransfer = {
    ...transfer,
    status: TRANSFER_STATUSES.COMPLETED,
    acceptedAt: now,
    completedAt: now,
    updatedAt: now,
  };

  const updatedTransfers = [...transfers];

  updatedTransfers[index] = updatedTransfer;

  await persistOwnershipChanges({
    updatedProducts,
    updatedServices,
    updatedIdentities,
    updatedTransfers,

    previousProducts,
    previousServices,
    previousIdentities,
    previousTransfers: transfers,

    productId: transfer.productId,
    fromOwnerId: transfer.fromUserId,
    toOwnerId: user.id,
  });

  return updatedTransfer;
};

export const getTransferById = (transferId) => {
  return getTransferWithAccess(transferId);
};

export const getOutgoingTransfers = () => {
  const user = getAuthenticatedUser();

  return expireTransfers()
    .filter((transfer) => transfer.fromUserId === user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export const getIncomingTransfers = () => {
  const user = getAuthenticatedUser();

  return expireTransfers()
    .filter((transfer) => transfer.toUserId === user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export const getTransferHistory = () => {
  const user = getAuthenticatedUser();

  return expireTransfers()
    .filter(
      (transfer) =>
        transfer.fromUserId === user.id || transfer.toUserId === user.id,
    )
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
};

export const getProductTransferHistory = (productId) => {
  const user = getAuthenticatedUser();

  if (typeof productId !== "string" || !productId.trim()) {
    throw new OwnershipTransferError("A valid product ID is required.");
  }

  return expireTransfers()
    .filter(
      (transfer) =>
        transfer.productId === productId &&
        (transfer.fromUserId === user.id || transfer.toUserId === user.id),
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export const getTransferStats = () => {
  const user = getAuthenticatedUser();
  const transfers = getTransferHistory();

  return {
    total: transfers.length,

    incoming: transfers.filter((transfer) => transfer.toUserId === user.id)
      .length,

    outgoing: transfers.filter((transfer) => transfer.fromUserId === user.id)
      .length,

    pending: transfers.filter(isActiveTransfer).length,

    completed: transfers.filter(
      (transfer) => transfer.status === TRANSFER_STATUSES.COMPLETED,
    ).length,

    rejected: transfers.filter(
      (transfer) => transfer.status === TRANSFER_STATUSES.REJECTED,
    ).length,

    cancelled: transfers.filter(
      (transfer) => transfer.status === TRANSFER_STATUSES.CANCELLED,
    ).length,

    expired: transfers.filter(
      (transfer) => transfer.status === TRANSFER_STATUSES.EXPIRED,
    ).length,
  };
};
