import { getItem, setItem, STORAGE_KEYS } from "../storage/localStorage.js";
import { getCurrentUser } from "../auth/sessionService.js";
import { getProductById } from "./products.js";

import {
  isRequired,
  hasMaxLength,
  isNonNegativeNumber,
  isValidDate,
} from "../utils/validators.js";

const MAX_DOCUMENTS = 10;

export const SERVICE_TYPES = Object.freeze({
  REPAIR: "repair",
  MAINTENANCE: "maintenance",
  INSPECTION: "inspection",
  REPLACEMENT: "replacement",
});

export const SERVICE_TYPE_LABELS = Object.freeze({
  [SERVICE_TYPES.REPAIR]: "Repair",
  [SERVICE_TYPES.MAINTENANCE]: "Maintenance",
  [SERVICE_TYPES.INSPECTION]: "Inspection",
  [SERVICE_TYPES.REPLACEMENT]: "Replacement",
});

export const SERVICE_CONDITIONS = Object.freeze({
  EXCELLENT: "excellent",
  GOOD: "good",
  FAIR: "fair",
  POOR: "poor",
});

export const SERVICE_CONDITION_LABELS = Object.freeze({
  [SERVICE_CONDITIONS.EXCELLENT]: "Excellent",
  [SERVICE_CONDITIONS.GOOD]: "Good",
  [SERVICE_CONDITIONS.FAIR]: "Fair",
  [SERVICE_CONDITIONS.POOR]: "Poor",
});

export class ServiceValidationError extends Error {
  constructor(errors) {
    super("Service record validation failed.");
    this.name = "ServiceValidationError";
    this.errors = errors;
  }
}

const generateId = () => {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));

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

const normalizeString = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

const normalizeDocumentIds = (documentIds) => {
  if (!Array.isArray(documentIds)) {
    return [];
  }

  return [
    ...new Set(
      documentIds
        .filter((id) => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
};

const normalizeServiceData = (data) => {
  return {
    productId: normalizeString(data.productId),
    serviceType: normalizeString(data.serviceType).toLowerCase(),
    serviceDate: normalizeString(data.serviceDate),
    serviceCenter: normalizeString(data.serviceCenter),
    technician: normalizeString(data.technician),
    description: normalizeString(data.description),
    cost:
      data.cost === "" || data.cost === null || data.cost === undefined
        ? null
        : Number(data.cost),
    warrantyCovered: data.warrantyCovered === true,
    condition: normalizeString(data.condition).toLowerCase(),
    referenceNumber: normalizeString(data.referenceNumber),
    notes: normalizeString(data.notes),
    documentIds: normalizeDocumentIds(data.documentIds),
  };
};

const getAuthenticatedUser = () => {
  const user = getCurrentUser();

  if (!user?.id) {
    throw new Error("You must be logged in to manage service records.");
  }

  return user;
};

const getStoredServices = () => {
  const services = getItem(STORAGE_KEYS.SERVICES, []);

  return Array.isArray(services) ? services : [];
};

const saveServices = (services) => {
  const saved = setItem(STORAGE_KEYS.SERVICES, services);

  if (!saved) {
    throw new Error("Unable to save service records. Please try again.");
  }

  return services;
};

const getUserServices = (userId) => {
  return getStoredServices().filter((service) => service.userId === userId);
};

const getOwnedProduct = (productId) => {
  if (!isRequired(productId)) {
    throw new Error("Please select a registered product.");
  }

  const product = getProductById(productId);

  if (!product) {
    throw new Error("Selected product was not found.");
  }

  return product;
};

export const validateService = (data) => {
  const errors = {};

  if (!isRequired(data.productId)) {
    errors.productId = "Please select a product.";
  }

  if (!isRequired(data.serviceType)) {
    errors.serviceType = "Please select a service type.";
  } else if (!Object.values(SERVICE_TYPES).includes(data.serviceType)) {
    errors.serviceType = "Please select a valid service type.";
  }

  if (!isRequired(data.serviceDate)) {
    errors.serviceDate = "Service date is required.";
  } else if (!isValidDate(data.serviceDate)) {
    errors.serviceDate = "Please enter a valid service date.";
  } else if (data.serviceDate > getTodayDate()) {
    errors.serviceDate = "Service date cannot be in the future.";
  }

  if (!hasMaxLength(data.serviceCenter, 120)) {
    errors.serviceCenter = "Service center cannot exceed 120 characters.";
  }

  if (!hasMaxLength(data.technician, 100)) {
    errors.technician = "Technician name cannot exceed 100 characters.";
  }

  if (!isRequired(data.description)) {
    errors.description = "Service description is required.";
  } else if (!hasMaxLength(data.description, 2000)) {
    errors.description = "Description cannot exceed 2000 characters.";
  }

  if (data.cost !== null && !isNonNegativeNumber(data.cost)) {
    errors.cost = "Enter a valid non-negative service cost.";
  }

  if (
    data.condition &&
    !Object.values(SERVICE_CONDITIONS).includes(data.condition)
  ) {
    errors.condition = "Please select a valid product condition.";
  }

  if (!hasMaxLength(data.referenceNumber, 100)) {
    errors.referenceNumber = "Reference number cannot exceed 100 characters.";
  }

  if (!hasMaxLength(data.notes, 1000)) {
    errors.notes = "Notes cannot exceed 1000 characters.";
  }

  if (!Array.isArray(data.documentIds)) {
    errors.documentIds = "Invalid supporting documents.";
  } else if (data.documentIds.length > MAX_DOCUMENTS) {
    errors.documentIds = `You can attach a maximum of ${MAX_DOCUMENTS} documents.`;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

const dispatchServicesUpdated = (operation, serviceId = null) => {
  window.dispatchEvent(
    new CustomEvent("proofpath:services-updated", {
      detail: {
        operation,
        serviceId,
      },
    }),
  );
};

const sortServices = (services, sort) => {
  const sorted = [...services];

  switch (sort) {
    case "oldest":
      return sorted.sort(
        (a, b) => new Date(a.serviceDate) - new Date(b.serviceDate),
      );

    case "cost-high":
      return sorted.sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));

    case "cost-low":
      return sorted.sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0));

    case "product-asc":
      return sorted.sort((a, b) => a.productName.localeCompare(b.productName));

    case "recent":
    default:
      return sorted.sort(
        (a, b) => new Date(b.serviceDate) - new Date(a.serviceDate),
      );
  }
};

export const addServiceRecord = (data) => {
  const user = getAuthenticatedUser();

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new TypeError("Service data must be a valid object.");
  }

  const serviceData = normalizeServiceData(data);

  const validation = validateService(serviceData);

  if (!validation.isValid) {
    throw new ServiceValidationError(validation.errors);
  }

  const product = getOwnedProduct(serviceData.productId);

  const now = new Date().toISOString();

  const service = {
    id: generateId(),
    userId: user.id,
    ...serviceData,

    productName: product.name,
    productBrand: product.brand,
    productModel: product.model,

    createdAt: now,
    updatedAt: now,
  };

  const services = getStoredServices();

  services.push(service);

  saveServices(services);

  dispatchServicesUpdated("create", service.id);

  return service;
};

export const getServiceRecords = ({
  productId = "all",
  serviceType = "all",
  search = "",
  sort = "recent",
} = {}) => {
  const user = getAuthenticatedUser();

  let services = getUserServices(user.id);

  if (productId !== "all") {
    services = services.filter((service) => service.productId === productId);
  }

  if (serviceType !== "all") {
    services = services.filter(
      (service) => service.serviceType === serviceType,
    );
  }

  const searchTerm = normalizeString(search).toLowerCase();

  if (searchTerm) {
    services = services.filter((service) => {
      const searchableFields = [
        service.productName,
        service.productBrand,
        service.productModel,
        service.serviceCenter,
        service.technician,
        service.description,
        service.referenceNumber,
        service.serviceType,
      ];

      return searchableFields.some((value) =>
        value?.toLowerCase().includes(searchTerm),
      );
    });
  }

  return sortServices(services, sort);
};

export const getServiceRecordById = (serviceId) => {
  if (!isRequired(serviceId)) {
    return null;
  }

  const user = getAuthenticatedUser();

  return (
    getUserServices(user.id).find((service) => service.id === serviceId) || null
  );
};

export const getProductServiceHistory = (productId) => {
  if (!isRequired(productId)) {
    return [];
  }

  getOwnedProduct(productId);

  const user = getAuthenticatedUser();

  return sortServices(
    getUserServices(user.id).filter(
      (service) => service.productId === productId,
    ),
    "recent",
  );
};

export const updateServiceRecord = (serviceId, updates) => {
  if (!isRequired(serviceId)) {
    throw new TypeError("A valid service record ID is required.");
  }

  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    throw new TypeError("Service updates must be a valid object.");
  }

  const user = getAuthenticatedUser();
  const services = getStoredServices();

  const actualIndex = services.findIndex(
    (service) => service.id === serviceId && service.userId === user.id,
  );

  if (actualIndex === -1) {
    throw new Error("Service record not found.");
  }

  const existingService = services[actualIndex];

  const allowedFields = [
    "productId",
    "serviceType",
    "serviceDate",
    "serviceCenter",
    "technician",
    "description",
    "cost",
    "warrantyCovered",
    "condition",
    "referenceNumber",
    "notes",
    "documentIds",
  ];

  const safeUpdates = {};

  allowedFields.forEach((field) => {
    if (Object.hasOwn(updates, field)) {
      safeUpdates[field] = updates[field];
    }
  });

  const serviceData = normalizeServiceData({
    ...existingService,
    ...safeUpdates,
  });

  const validation = validateService(serviceData);

  if (!validation.isValid) {
    throw new ServiceValidationError(validation.errors);
  }

  const product = getOwnedProduct(serviceData.productId);

  const updatedService = {
    ...existingService,
    ...serviceData,

    productName: product.name,
    productBrand: product.brand,
    productModel: product.model,

    updatedAt: new Date().toISOString(),
  };

  services[actualIndex] = updatedService;

  saveServices(services);

  dispatchServicesUpdated("update", serviceId);

  return updatedService;
};

export const deleteServiceRecord = (serviceId) => {
  if (!isRequired(serviceId)) {
    throw new TypeError("A valid service record ID is required.");
  }

  const user = getAuthenticatedUser();
  const services = getStoredServices();

  const actualIndex = services.findIndex(
    (service) => service.id === serviceId && service.userId === user.id,
  );

  if (actualIndex === -1) {
    return false;
  }

  services.splice(actualIndex, 1);

  saveServices(services);

  dispatchServicesUpdated("delete", serviceId);

  return true;
};

export const getServiceStats = ({ productId = "all" } = {}) => {
  const user = getAuthenticatedUser();

  let services = getUserServices(user.id);

  if (productId !== "all") {
    services = services.filter((service) => service.productId === productId);
  }

  const stats = {
    totalServices: services.length,
    repairs: 0,
    maintenance: 0,
    inspections: 0,
    replacements: 0,
    warrantyCovered: 0,
    totalCost: 0,
    averageCost: 0,
    latestServiceDate: null,
  };

  services.forEach((service) => {
    if (service.serviceType === SERVICE_TYPES.REPAIR) {
      stats.repairs += 1;
    }

    if (service.serviceType === SERVICE_TYPES.MAINTENANCE) {
      stats.maintenance += 1;
    }

    if (service.serviceType === SERVICE_TYPES.INSPECTION) {
      stats.inspections += 1;
    }

    if (service.serviceType === SERVICE_TYPES.REPLACEMENT) {
      stats.replacements += 1;
    }

    if (service.warrantyCovered) {
      stats.warrantyCovered += 1;
    }

    stats.totalCost += Number(service.cost) || 0;
  });

  if (services.length) {
    stats.latestServiceDate = sortServices(services, "recent")[0].serviceDate;
  }

  stats.averageCost =
    services.length > 0
      ? Number((stats.totalCost / services.length).toFixed(2))
      : 0;

  stats.totalCost = Number(stats.totalCost.toFixed(2));

  return stats;
};

export const getServiceTypes = () => {
  return Object.values(SERVICE_TYPES);
};

export const getServiceTypeLabel = (type) => {
  return SERVICE_TYPE_LABELS[type] || "Unknown service";
};

export const getServiceConditions = () => {
  return Object.values(SERVICE_CONDITIONS);
};

export const getServiceConditionLabel = (condition) => {
  return SERVICE_CONDITION_LABELS[condition] || "Not specified";
};

export const canDeleteServiceRecord = (serviceId) => {
  return Boolean(getServiceRecordById(serviceId));
};
