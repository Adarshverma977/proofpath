import { getProducts, getProductStats } from "./products.js";
import {
  getWarranties,
  getWarrantyStats,
  WARRANTY_STATUSES,
} from "./warranty.js";
import {
  getServiceRecords,
  getServiceStats,
  SERVICE_TYPES,
} from "./services.js";
import { getDocuments, DOCUMENT_CATEGORIES } from "./documents.js";
import { getStorageEstimate } from "../storage/indexedDB.js";

export const ANALYTICS_RANGES = Object.freeze({
  SEVEN_DAYS: "7d",
  THIRTY_DAYS: "30d",
  NINETY_DAYS: "90d",
  TWELVE_MONTHS: "12m",
  ALL_TIME: "all",
});

const RANGE_DAYS = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "12m": 365,
  all: null,
};

const getStartOfDay = (date = new Date()) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const parseDate = (value) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
};

const getRangeStart = (range) => {
  const days = RANGE_DAYS[range];

  if (days === undefined) {
    throw new Error(`Unsupported analytics range: ${range}`);
  }

  if (days === null) {
    return null;
  }

  const start = getStartOfDay();
  start.setDate(start.getDate() - (days - 1));

  return start;
};

const isWithinRange = (value, startDate) => {
  if (!startDate) return true;

  const date = parseDate(value);

  if (!date) return false;

  return date >= startDate && date <= new Date();
};

const getPercentage = (value, total) => {
  if (!total) return 0;

  return Number(((value / total) * 100).toFixed(1));
};

const roundCurrency = (value) => {
  return Number((Number(value) || 0).toFixed(2));
};

const getValidCosts = (services) => {
  return services
    .map((service) => Number(service.cost))
    .filter((cost) => Number.isFinite(cost) && cost >= 0);
};

const getAverage = (values) => {
  if (!values.length) return 0;

  return roundCurrency(
    values.reduce((total, value) => total + value, 0) / values.length,
  );
};

const getMonthlyKey = (value) => {
  const date = parseDate(value);

  if (!date) return null;

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const getMonthLabel = (date) => {
  return date.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
};

const getLastMonths = (count = 6) => {
  const months = [];
  const current = new Date();

  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(current.getFullYear(), current.getMonth() - index, 1);

    months.push({
      key: getMonthlyKey(date),
      label: getMonthLabel(date),
      products: 0,
      services: 0,
      documents: 0,
      serviceCost: 0,
    });
  }

  return months;
};

const buildMonthlyTrends = ({ products, services, documents, months = 6 }) => {
  const trends = getLastMonths(months);
  const trendMap = new Map(trends.map((item) => [item.key, item]));

  products.forEach((product) => {
    const key = getMonthlyKey(product.purchaseDate);
    const month = trendMap.get(key);

    if (month) month.products += 1;
  });

  services.forEach((service) => {
    const key = getMonthlyKey(service.serviceDate);
    const month = trendMap.get(key);

    if (month) {
      month.services += 1;
      month.serviceCost += Number(service.cost) || 0;
    }
  });

  documents.forEach((document) => {
    const key = getMonthlyKey(document.createdAt);
    const month = trendMap.get(key);

    if (month) month.documents += 1;
  });

  trends.forEach((month) => {
    month.serviceCost = roundCurrency(month.serviceCost);
  });

  return trends;
};

export const getAnalyticsOverview = async () => {
  const products = getProducts();
  const productStats = getProductStats();
  const warrantyStats = getWarrantyStats();
  const serviceStats = getServiceStats();
  const documents = await getDocuments();

  const totalDocumentSize = documents.reduce(
    (total, document) => total + (Number(document.size) || 0),
    0,
  );

  return {
    totalProducts: products.length,
    totalPurchaseValue: roundCurrency(productStats.totalPurchaseValue),

    totalWarranties: warrantyStats.totalWithWarranty,
    activeWarranties: warrantyStats.active,
    expiringWarranties: warrantyStats.expiring,
    expiredWarranties: warrantyStats.expired,
    upcomingWarranties: warrantyStats.upcoming,

    totalServices: serviceStats.totalServices,
    totalServiceCost: serviceStats.totalCost,
    averageServiceCost: serviceStats.averageCost,

    totalDocuments: documents.length,
    totalDocumentSize,
    totalDocumentSizeInMB: Number(
      (totalDocumentSize / (1024 * 1024)).toFixed(2),
    ),
  };
};

export const getWarrantyAnalytics = () => {
  const stats = getWarrantyStats();
  const warranties = getWarranties();

  const distribution = [
    {
      status: WARRANTY_STATUSES.ACTIVE,
      label: "Active",
      value: stats.active,
    },
    {
      status: WARRANTY_STATUSES.EXPIRING,
      label: "Expiring soon",
      value: stats.expiring,
    },
    {
      status: WARRANTY_STATUSES.EXPIRED,
      label: "Expired",
      value: stats.expired,
    },
    {
      status: WARRANTY_STATUSES.UPCOMING,
      label: "Upcoming",
      value: stats.upcoming,
    },
  ];

  const total = distribution.reduce((sum, item) => sum + item.value, 0);

  const upcomingExpirations = warranties
    .filter(
      (warranty) =>
        warranty.daysRemaining !== null &&
        warranty.daysRemaining >= 0 &&
        warranty.daysRemaining <= 30,
    )
    .sort((a, b) => a.daysRemaining - b.daysRemaining)
    .slice(0, 5);

  return {
    total,
    distribution: distribution.map((item) => ({
      ...item,
      percentage: getPercentage(item.value, total),
    })),
    upcomingExpirations,
  };
};

export const getProductCategoryAnalytics = () => {
  const products = getProducts();
  const categoryCounts = {};

  products.forEach((product) => {
    const category = product.category || "Other";

    categoryCounts[category] = (categoryCounts[category] || 0) + 1;
  });

  const total = products.length;

  const distribution = Object.entries(categoryCounts)
    .map(([category, count]) => ({
      category,
      count,
      percentage: getPercentage(count, total),
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalProducts: total,
    totalPurchaseValue: roundCurrency(getProductStats().totalPurchaseValue),
    distribution,
    topCategory: distribution[0] || null,
  };
};

export const getServiceAnalytics = () => {
  const services = getServiceRecords();
  const costs = getValidCosts(services);

  const totalCost = roundCurrency(
    costs.reduce((total, cost) => total + cost, 0),
  );

  const typeConfig = [
    { type: SERVICE_TYPES.REPAIR, label: "Repair" },
    { type: SERVICE_TYPES.MAINTENANCE, label: "Maintenance" },
    { type: SERVICE_TYPES.INSPECTION, label: "Inspection" },
    { type: SERVICE_TYPES.REPLACEMENT, label: "Replacement" },
  ];

  const distribution = typeConfig.map(({ type, label }) => {
    const count = services.filter(
      (service) => service.serviceType === type,
    ).length;

    return {
      type,
      label,
      count,
      percentage: getPercentage(count, services.length),
    };
  });

  const warrantyCovered = services.filter(
    (service) => service.warrantyCovered === true,
  ).length;

  const recentServices = [...services]
    .sort(
      (a, b) =>
        new Date(b.serviceDate).getTime() - new Date(a.serviceDate).getTime(),
    )
    .slice(0, 5);

  return {
    totalServices: services.length,
    totalCost,
    knownCostRecords: costs.length,
    averageKnownCost: getAverage(costs),
    warrantyCovered,
    warrantyCoveredPercentage: getPercentage(warrantyCovered, services.length),
    distribution,
    recentServices,
  };
};

export const getDocumentAnalytics = async () => {
  const documents = await getDocuments();

  const categoryConfig = [
    {
      category: DOCUMENT_CATEGORIES.INVOICE,
      label: "Invoices",
    },
    {
      category: DOCUMENT_CATEGORIES.WARRANTY_CERTIFICATE,
      label: "Warranty certificates",
    },
    {
      category: DOCUMENT_CATEGORIES.REPAIR_RECEIPT,
      label: "Repair receipts",
    },
  ];

  const totalSize = documents.reduce(
    (total, document) => total + (Number(document.size) || 0),
    0,
  );

  const distribution = categoryConfig.map(({ category, label }) => {
    const matchingDocuments = documents.filter(
      (document) => document.category === category,
    );

    const size = matchingDocuments.reduce(
      (total, document) => total + (Number(document.size) || 0),
      0,
    );

    return {
      category,
      label,
      count: matchingDocuments.length,
      size,
      percentage: getPercentage(matchingDocuments.length, documents.length),
    };
  });

  const recentDocuments = [...documents]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5);

  return {
    totalDocuments: documents.length,
    totalSize,
    totalSizeInMB: Number((totalSize / (1024 * 1024)).toFixed(2)),
    distribution,
    recentDocuments,
  };
};

export const getAnalyticsByDateRange = async (
  range = ANALYTICS_RANGES.THIRTY_DAYS,
) => {
  const startDate = getRangeStart(range);

  const products = getProducts();
  const services = getServiceRecords();
  const documents = await getDocuments();

  const filteredProducts = products.filter((product) =>
    isWithinRange(product.purchaseDate, startDate),
  );

  const filteredServices = services.filter((service) =>
    isWithinRange(service.serviceDate, startDate),
  );

  const filteredDocuments = documents.filter((document) =>
    isWithinRange(document.createdAt, startDate),
  );

  const filteredServiceCosts = getValidCosts(filteredServices);

  return {
    range,
    startDate: startDate?.toISOString() || null,

    products: {
      total: filteredProducts.length,
      purchaseValue: roundCurrency(
        filteredProducts.reduce(
          (total, product) => total + (Number(product.purchasePrice) || 0),
          0,
        ),
      ),
    },

    services: {
      total: filteredServices.length,
      totalCost: roundCurrency(
        filteredServiceCosts.reduce((total, cost) => total + cost, 0),
      ),
      averageCost: getAverage(filteredServiceCosts),
    },

    documents: {
      total: filteredDocuments.length,
      totalSize: filteredDocuments.reduce(
        (total, document) => total + (Number(document.size) || 0),
        0,
      ),
    },
  };
};

export const getAnalyticsDashboardData = async ({
  range = ANALYTICS_RANGES.THIRTY_DAYS,
} = {}) => {
  const [
    overview,
    warranty,
    products,
    services,
    documents,
    dateRange,
    storage,
    allDocuments,
  ] = await Promise.all([
    getAnalyticsOverview(),
    Promise.resolve(getWarrantyAnalytics()),
    Promise.resolve(getProductCategoryAnalytics()),
    Promise.resolve(getServiceAnalytics()),
    getDocumentAnalytics(),
    getAnalyticsByDateRange(range),
    getStorageEstimate(),
    getDocuments(),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    range,
    overview,
    warranty,
    products,
    services,
    documents,
    dateRange,
    browserStorage: storage,
    trends: buildMonthlyTrends({
      products: getProducts(),
      services: getServiceRecords(),
      documents: allDocuments,
    }),
  };
};