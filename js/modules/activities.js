import { getItem, setItem, STORAGE_KEYS } from "../storage/localStorage.js";

import { getCurrentUser } from "../auth/sessionService.js";

export const ACTIVITY_TYPES = Object.freeze({
  PRODUCT_ADDED: "product-added",
  PRODUCT_UPDATED: "product-updated",
  PRODUCT_DELETED: "product-deleted",

  DOCUMENT_UPLOADED: "document-uploaded",
  DOCUMENT_DELETED: "document-deleted",

  CLAIM_SUBMITTED: "claim-submitted",
  CLAIM_UPDATED: "claim-updated",

  SERVICE_ADDED: "service-added",
  SERVICE_UPDATED: "service-updated",
  SERVICE_DELETED: "service-deleted",

  OWNERSHIP_CREATED: "ownership-created",
  OWNERSHIP_COMPLETED: "ownership-completed",
});

const generateId = () => {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

const getAuthenticatedUser = () => {
  const user = getCurrentUser();

  if (!user?.id) {
    throw new Error("You must be logged in to manage activities.");
  }

  return user;
};

const getStoredActivities = () => {
  const activities = getItem(STORAGE_KEYS.ACTIVITIES, []);

  return Array.isArray(activities) ? activities : [];
};

const saveActivities = (activities) => {
  if (!setItem(STORAGE_KEYS.ACTIVITIES, activities)) {
    throw new Error("Unable to save activity. Please try again.");
  }

  return activities;
};

const dispatchActivitiesUpdated = (operation, activityId = null) => {
  window.dispatchEvent(
    new CustomEvent("proofpath:activities-updated", {
      detail: {
        operation,
        activityId,
      },
    }),
  );
};

const normalizeText = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

export const addActivity = ({
  type,
  title,
  description = "",
  entityId = null,
  entityType = null,
} = {}) => {
  const user = getAuthenticatedUser();

  if (!Object.values(ACTIVITY_TYPES).includes(type)) {
    throw new Error("Invalid activity type.");
  }

  const normalizedTitle = normalizeText(title);
  const normalizedDescription = normalizeText(description);

  if (!normalizedTitle) {
    throw new Error("Activity title is required.");
  }

  const activity = {
    id: generateId(),
    userId: user.id,
    type,
    title: normalizedTitle,
    description: normalizedDescription,
    entityId,
    entityType,
    createdAt: new Date().toISOString(),
  };

  const activities = getStoredActivities();

  activities.push(activity);

  saveActivities(activities);

  dispatchActivitiesUpdated("create", activity.id);

  return activity;
};

export const getActivities = ({
  limit = null,
  type = "all",
  sort = "recent",
} = {}) => {
  const user = getAuthenticatedUser();

  let activities = getStoredActivities().filter(
    (activity) => activity.userId === user.id,
  );

  if (type !== "all") {
    activities = activities.filter((activity) => activity.type === type);
  }

  activities.sort((first, second) => {
    const difference = new Date(second.createdAt) - new Date(first.createdAt);

    return sort === "oldest" ? -difference : difference;
  });

  if (Number.isInteger(limit) && limit >= 0) {
    activities = activities.slice(0, limit);
  }

  return activities;
};

export const getRecentActivities = (limit = 5) => {
  return getActivities({
    limit,
    sort: "recent",
  });
};

export const getActivityStats = () => {
  const activities = getActivities();

  return {
    total: activities.length,
    products: activities.filter((item) => item.type.startsWith("product-"))
      .length,
    documents: activities.filter((item) => item.type.startsWith("document-"))
      .length,
    claims: activities.filter((item) => item.type.startsWith("claim-")).length,
    services: activities.filter((item) => item.type.startsWith("service-"))
      .length,
    ownership: activities.filter((item) => item.type.startsWith("ownership-"))
      .length,
  };
};

export const deleteActivity = (activityId) => {
  if (!activityId) {
    throw new Error("Activity ID is required.");
  }

  const user = getAuthenticatedUser();
  const activities = getStoredActivities();

  const filteredActivities = activities.filter(
    (activity) => !(activity.id === activityId && activity.userId === user.id),
  );

  if (filteredActivities.length === activities.length) {
    return false;
  }

  saveActivities(filteredActivities);

  dispatchActivitiesUpdated("delete", activityId);

  return true;
};

export const clearActivities = () => {
  const user = getAuthenticatedUser();

  const activities = getStoredActivities();

  const remainingActivities = activities.filter(
    (activity) => activity.userId !== user.id,
  );

  saveActivities(remainingActivities);

  dispatchActivitiesUpdated("clear");

  return true;
};
