import { getItem, setItem, STORAGE_KEYS } from "../storage/localStorage.js";
import { getCurrentUser } from "../auth/sessionService.js";

import {
  isRequired,
  hasMaxLength,
  isNonNegativeNumber,
  isValidDate,
  isValidDateRange,
} from "../utils/validators.js";

const EXPIRING_SOON_DAYS = 30;
const QR_IDENTITIES_KEY = "qr-identities";

const PRODUCT_CATEGORIES = Object.freeze([
  "Electronics",
  "Home Appliances",
  "Mobile & Accessories",
  "Computers & Laptops",
  "Fashion",
  "Furniture",
  "Vehicles",
  "Other",
]);

const ALLOWED_PRODUCT_FIELDS = Object.freeze([
  "name",
  "brand",
  "model",
  "category",
  "serialNumber",
  "purchaseDate",
  "purchasePrice",
  "warrantyStartDate",
  "warrantyEndDate",
  "description",
  "imageId",
]);

export class ProductValidationError extends Error {
  constructor(errors) {
    super("Product validation failed.");
    this.name = "ProductValidationError";
    this.errors = errors;
  }
}

const generateId = () => {
  const cryptoAPI = globalThis.crypto;

  if (typeof cryptoAPI?.randomUUID === "function") {
    return cryptoAPI.randomUUID();
  }

  if (typeof cryptoAPI?.getRandomValues !== "function") {
    throw new Error("Secure ID generation is unavailable in this browser.");
  }

  const bytes = cryptoAPI.getRandomValues(new Uint8Array(16));

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

const getTodayDate = () => {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getDaysDifference = (startDate, endDate) => {
  if (!isValidDate(startDate) || !isValidDate(endDate)) {
    return null;
  }

  const [startYear, startMonth, startDay] = startDate.split("-").map(Number);
  const [endYear, endMonth, endDay] = endDate.split("-").map(Number);

  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);

  return Math.round((end - start) / 86400000);
};

const normalizeString = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

const normalizePurchasePrice = (value) => {
  if (
    value === null ||
    value === undefined ||
    (typeof value === "string" && !value.trim())
  ) {
    return "";
  }

  return Number(value);
};

const normalizeProductData = (data) => {
  return {
    name: normalizeString(data.name),
    brand: normalizeString(data.brand),
    model: normalizeString(data.model),
    category: normalizeString(data.category),
    serialNumber: normalizeString(data.serialNumber),
    purchaseDate: normalizeString(data.purchaseDate),
    purchasePrice: normalizePurchasePrice(data.purchasePrice),
    warrantyStartDate: normalizeString(data.warrantyStartDate),
    warrantyEndDate: normalizeString(data.warrantyEndDate),
    description: normalizeString(data.description),
    imageId: normalizeString(data.imageId) || null,
  };
};

const isValidObject = (value) => {
  return value !== null && typeof value === "object" && !Array.isArray(value);
};

const getAuthenticatedUser = () => {
  const user = getCurrentUser();

  if (!user?.id || typeof user.id !== "string") {
    throw new Error("You must be logged in to manage products.");
  }

  return user;
};

const getStoredProducts = () => {
  const products = getItem(STORAGE_KEYS.PRODUCTS, []);

  if (!Array.isArray(products)) {
    return [];
  }

  return products.filter((product) => isValidObject(product));
};

const saveProducts = (products) => {
  if (!Array.isArray(products)) {
    throw new TypeError("Products must be stored as an array.");
  }

  const saved = setItem(STORAGE_KEYS.PRODUCTS, products);

  if (!saved) {
    throw new Error("Unable to save products. Please try again.");
  }

  return products;
};

const getUserProducts = (userId) => {
  return getStoredProducts().filter((product) => product.userId === userId);
};

const getStoredQRIdentities = () => {
  const identities = getItem(QR_IDENTITIES_KEY, []);

  if (!Array.isArray(identities)) {
    throw new Error(
      "Stored QR identities are invalid. Product deletion cancelled.",
    );
  }

  return identities;
};

const revokeProductQRIdentities = (productId, userId) => {
  const identities = getStoredQRIdentities();
  const now = new Date().toISOString();

  let hasChanges = false;

  const updatedIdentities = identities.map((identity) => {
    if (
      !isValidObject(identity) ||
      identity.productId !== productId ||
      identity.ownerId !== userId ||
      identity.isActive !== true
    ) {
      return identity;
    }

    hasChanges = true;

    return {
      ...identity,
      isActive: false,
      updatedAt: now,
      revokedAt: now,
      revocationReason: "product-deleted",
    };
  });

  if (hasChanges && !setItem(QR_IDENTITIES_KEY, updatedIdentities)) {
    throw new Error("Unable to revoke associated QR identities.");
  }

  return {
    previousIdentities: identities,
    hasChanges,
  };
};

const hasDuplicateSerialNumber = (
  serialNumber,
  userId,
  excludeProductId = null,
) => {
  const normalizedSerial = normalizeString(serialNumber).toLowerCase();

  if (!normalizedSerial) {
    return false;
  }

  return getUserProducts(userId).some((product) => {
    const existingSerial = normalizeString(product.serialNumber).toLowerCase();

    return (
      existingSerial === normalizedSerial && product.id !== excludeProductId
    );
  });
};

export const validateProduct = (data, userId, excludeProductId = null) => {
  const errors = {};

  if (!isValidObject(data)) {
    return {
      isValid: false,
      errors: {
        general: "Product data must be a valid object.",
      },
    };
  }

  if (!isRequired(data.name)) {
    errors.name = "Product name is required.";
  } else if (!hasMaxLength(data.name, 100)) {
    errors.name = "Product name cannot exceed 100 characters.";
  }

  if (!isRequired(data.brand)) {
    errors.brand = "Brand is required.";
  } else if (!hasMaxLength(data.brand, 80)) {
    errors.brand = "Brand cannot exceed 80 characters.";
  }

  if (!isRequired(data.model)) {
    errors.model = "Model is required.";
  } else if (!hasMaxLength(data.model, 80)) {
    errors.model = "Model cannot exceed 80 characters.";
  }

  if (!isRequired(data.category)) {
    errors.category = "Category is required.";
  } else if (!PRODUCT_CATEGORIES.includes(data.category)) {
    errors.category = "Please select a valid product category.";
  }

  if (!hasMaxLength(data.serialNumber, 100)) {
    errors.serialNumber = "Serial number cannot exceed 100 characters.";
  } else if (
    userId &&
    hasDuplicateSerialNumber(data.serialNumber, userId, excludeProductId)
  ) {
    errors.serialNumber = "This serial number already exists.";
  }

  if (!isRequired(data.purchaseDate)) {
    errors.purchaseDate = "Purchase date is required.";
  } else if (!isValidDate(data.purchaseDate)) {
    errors.purchaseDate = "Please enter a valid purchase date.";
  } else if (data.purchaseDate > getTodayDate()) {
    errors.purchaseDate = "Purchase date cannot be in the future.";
  }

  if (!isRequired(data.purchasePrice)) {
    errors.purchasePrice = "Purchase price is required.";
  } else if (!isNonNegativeNumber(data.purchasePrice)) {
    errors.purchasePrice =
      "Purchase price must be a valid non-negative number.";
  }

  if (data.warrantyStartDate && !isValidDate(data.warrantyStartDate)) {
    errors.warrantyStartDate = "Please enter a valid warranty start date.";
  }

  if (data.warrantyEndDate && !isValidDate(data.warrantyEndDate)) {
    errors.warrantyEndDate = "Please enter a valid warranty end date.";
  }

  if (Boolean(data.warrantyStartDate) !== Boolean(data.warrantyEndDate)) {
    errors.warrantyEndDate =
      "Both warranty start and end dates are required together.";
  } else if (
    data.warrantyStartDate &&
    data.warrantyEndDate &&
    !isValidDateRange(data.warrantyStartDate, data.warrantyEndDate)
  ) {
    errors.warrantyEndDate =
      "Warranty end date must be after or equal to its start date.";
  }

  if (
    data.warrantyStartDate &&
    data.purchaseDate &&
    isValidDate(data.warrantyStartDate) &&
    isValidDate(data.purchaseDate) &&
    data.warrantyStartDate < data.purchaseDate
  ) {
    errors.warrantyStartDate =
      "Warranty start date cannot be before purchase date.";
  }

  if (!hasMaxLength(data.description, 1000)) {
    errors.description = "Description cannot exceed 1000 characters.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

export const getWarrantyStatus = (product) => {
  if (!isValidObject(product)) {
    return "unknown";
  }

  const { warrantyStartDate, warrantyEndDate } = product;

  if (!warrantyEndDate || !isValidDate(warrantyEndDate)) {
    return "unknown";
  }

  if (warrantyStartDate && !isValidDate(warrantyStartDate)) {
    return "unknown";
  }

  if (warrantyStartDate && warrantyStartDate > warrantyEndDate) {
    return "unknown";
  }

  const today = getTodayDate();

  if (warrantyStartDate && today < warrantyStartDate) {
    return "upcoming";
  }

  if (warrantyEndDate < today) {
    return "expired";
  }

  const remainingDays = getDaysDifference(today, warrantyEndDate);

  if (remainingDays === null) {
    return "unknown";
  }

  if (remainingDays <= EXPIRING_SOON_DAYS) {
    return "expiring";
  }

  return "active";
};

export const getWarrantyDaysRemaining = (product) => {
  if (
    !isValidObject(product) ||
    !product.warrantyEndDate ||
    !isValidDate(product.warrantyEndDate)
  ) {
    return null;
  }

  return getDaysDifference(getTodayDate(), product.warrantyEndDate);
};

export const addProduct = (data) => {
  const user = getAuthenticatedUser();

  if (!isValidObject(data)) {
    throw new TypeError("Product data must be a valid object.");
  }

  const productData = normalizeProductData(data);

  const validation = validateProduct(productData, user.id);

  if (!validation.isValid) {
    throw new ProductValidationError(validation.errors);
  }

  const now = new Date().toISOString();

  const product = {
    id: generateId(),
    userId: user.id,
    ...productData,
    createdAt: now,
    updatedAt: now,
  };

  const products = getStoredProducts();

  products.push(product);

  saveProducts(products);

  return product;
};

export const getProducts = () => {
  const user = getAuthenticatedUser();

  return getUserProducts(user.id).sort((a, b) => {
    const firstDate = Date.parse(a.createdAt) || 0;
    const secondDate = Date.parse(b.createdAt) || 0;

    return secondDate - firstDate;
  });
};

export const getProductById = (productId) => {
  if (!isRequired(productId)) {
    return null;
  }

  const user = getAuthenticatedUser();

  return (
    getUserProducts(user.id).find((product) => product.id === productId) || null
  );
};

export const updateProduct = (productId, updates) => {
  if (!isRequired(productId)) {
    throw new TypeError("A valid product ID is required.");
  }

  if (!isValidObject(updates)) {
    throw new TypeError("Product updates must be a valid object.");
  }

  const user = getAuthenticatedUser();
  const products = getStoredProducts();

  const actualIndex = products.findIndex(
    (product) => product.id === productId && product.userId === user.id,
  );

  if (actualIndex === -1) {
    throw new Error("Product not found.");
  }

  const existingProduct = products[actualIndex];

  const safeUpdates = {};

  ALLOWED_PRODUCT_FIELDS.forEach((field) => {
    if (Object.hasOwn(updates, field)) {
      safeUpdates[field] = updates[field];
    }
  });

  const productData = normalizeProductData({
    ...existingProduct,
    ...safeUpdates,
  });

  const validation = validateProduct(productData, user.id, productId);

  if (!validation.isValid) {
    throw new ProductValidationError(validation.errors);
  }

  const updatedProduct = {
    ...existingProduct,
    ...productData,
    updatedAt: new Date().toISOString(),
  };

  products[actualIndex] = updatedProduct;

  saveProducts(products);

  return updatedProduct;
};

export const prepareProductOwnershipTransfer = ({
  transferId,
  productId,
  fromUserId,
  toUserId,
} = {}) => {
  const user = getAuthenticatedUser();

  if (
    !isRequired(transferId) ||
    !isRequired(productId) ||
    !isRequired(fromUserId) ||
    !isRequired(toUserId)
  ) {
    throw new TypeError("Valid transfer, product and owner IDs are required.");
  }

  if (fromUserId === toUserId) {
    throw new Error(
      "Product ownership cannot be transferred to the same user.",
    );
  }

  if (user.id !== toUserId) {
    throw new Error(
      "Only the intended recipient can complete this ownership transfer.",
    );
  }

  const transfers = getItem(STORAGE_KEYS.OWNERSHIP_TRANSFERS, []);

  if (!Array.isArray(transfers)) {
    throw new Error("Stored ownership transfer records are invalid.");
  }

  const transfer = transfers.find(
    (item) => isValidObject(item) && item.id === transferId,
  );

  if (
    !transfer ||
    transfer.productId !== productId ||
    transfer.fromUserId !== fromUserId ||
    transfer.toUserId !== toUserId ||
    transfer.status !== "pending-acceptance"
  ) {
    throw new Error("No valid approved ownership transfer was found.");
  }

  if (
    !transfer.expiresAt ||
    !Number.isFinite(Date.parse(transfer.expiresAt)) ||
    Date.parse(transfer.expiresAt) <= Date.now()
  ) {
    throw new Error("This ownership transfer has expired.");
  }

  const previousProducts = getStoredProducts();

  const productIndex = previousProducts.findIndex(
    (product) => product.id === productId && product.userId === fromUserId,
  );

  if (productIndex === -1) {
    throw new Error("Product is no longer owned by the original owner.");
  }

  const now = new Date().toISOString();
  const updatedProducts = [...previousProducts];

  updatedProducts[productIndex] = {
    ...updatedProducts[productIndex],
    userId: toUserId,
    ownershipTransferredAt: now,
    updatedAt: now,
  };

  return {
    previousProducts,
    updatedProducts,
    transferredProduct: updatedProducts[productIndex],
  };
};

export const deleteProduct = (productId) => {
  if (!isRequired(productId)) {
    throw new TypeError("A valid product ID is required.");
  }

  const user = getAuthenticatedUser();
  const products = getStoredProducts();

  const productIndex = products.findIndex(
    (product) => product.id === productId && product.userId === user.id,
  );

  if (productIndex === -1) {
    return false;
  }

  const updatedProducts = products.filter(
    (product) => !(product.id === productId && product.userId === user.id),
  );

  const qrCleanup = revokeProductQRIdentities(productId, user.id);

  try {
    saveProducts(updatedProducts);
  } catch (error) {
    if (
      qrCleanup.hasChanges &&
      !setItem(QR_IDENTITIES_KEY, qrCleanup.previousIdentities)
    ) {
      throw new Error(
        "Product deletion failed and QR identity rollback also failed. Please review local data.",
      );
    }

    throw error;
  }

  return true;
};

export const searchProducts = (query) => {
  const products = getProducts();

  const searchTerm = normalizeString(query).toLowerCase();

  if (!searchTerm) {
    return products;
  }

  return products.filter((product) => {
    const searchableFields = [
      product.name,
      product.brand,
      product.model,
      product.category,
      product.serialNumber,
      product.description,
    ];

    return searchableFields.some(
      (value) =>
        typeof value === "string" && value.toLowerCase().includes(searchTerm),
    );
  });
};

export const filterProducts = ({
  category = "all",
  warrantyStatus = "all",
} = {}) => {
  let products = getProducts();

  if (category !== "all") {
    products = products.filter((product) => product.category === category);
  }

  if (warrantyStatus !== "all") {
    products = products.filter(
      (product) => getWarrantyStatus(product) === warrantyStatus,
    );
  }

  return products;
};

export const getProductStats = () => {
  const products = getProducts();

  const stats = {
    totalProducts: products.length,
    activeWarranties: 0,
    expiringSoon: 0,
    expiredWarranties: 0,
    upcomingWarranties: 0,
    unknownWarranties: 0,
    totalPurchaseValue: 0,
    categoryDistribution: {},
  };

  products.forEach((product) => {
    const warrantyStatus = getWarrantyStatus(product);

    if (warrantyStatus === "active") {
      stats.activeWarranties += 1;
    } else if (warrantyStatus === "expiring") {
      stats.expiringSoon += 1;
    } else if (warrantyStatus === "expired") {
      stats.expiredWarranties += 1;
    } else if (warrantyStatus === "upcoming") {
      stats.upcomingWarranties += 1;
    } else {
      stats.unknownWarranties += 1;
    }

    stats.totalPurchaseValue += Number(product.purchasePrice) || 0;

    const category = product.category;

    stats.categoryDistribution[category] =
      (stats.categoryDistribution[category] || 0) + 1;
  });

  return stats;
};

export const getProductCategories = () => {
  return [...PRODUCT_CATEGORIES];
};
