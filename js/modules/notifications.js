import { getItem, setItem, STORAGE_KEYS } from "../storage/localStorage.js";
import { getCurrentUser } from "../auth/sessionService.js";

export const NOTIFICATION_TYPES = Object.freeze({
  WARRANTY_EXPIRING: "warranty-expiring",
  WARRANTY_EXPIRED: "warranty-expired",
  SERVICE_UPDATE: "service-update",
  OWNERSHIP_APPROVED: "ownership-approved",
  OWNERSHIP_REJECTED: "ownership-rejected",
  OWNERSHIP_CANCELLED: "ownership-cancelled",
  OWNERSHIP_COMPLETED: "ownership-completed",
  DOCUMENT_UPDATE: "document-update",
  SYSTEM: "system",
});

const getAuthenticatedUser = () => {
  const user = getCurrentUser();

  if (!user?.id) {
    throw new Error("Authentication is required to manage notifications.");
  }

  return user;
};

const getStoredNotifications = () => {
  const notifications = getItem(STORAGE_KEYS.NOTIFICATIONS, []);

  return Array.isArray(notifications) ? notifications : [];
};

const saveNotifications = (notifications) => {
  const saved = setItem(STORAGE_KEYS.NOTIFICATIONS, notifications);

  if (!saved) {
    throw new Error("Unable to save notifications.");
  }

  return notifications;
};

const createId = () => {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const values = new Uint8Array(16);
  crypto.getRandomValues(values);

  return Array.from(values, (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
};

const validateNotification = ({
  type,
  title,
  message,
  entityType,
  entityId,
}) => {
  if (!Object.values(NOTIFICATION_TYPES).includes(type)) {
    throw new TypeError("Invalid notification type.");
  }

  if (typeof title !== "string" || !title.trim()) {
    throw new TypeError("Notification title is required.");
  }

  if (typeof message !== "string" || !message.trim()) {
    throw new TypeError("Notification message is required.");
  }

  if (entityType !== null && typeof entityType !== "string") {
    throw new TypeError("Invalid notification entity type.");
  }

  if (entityId !== null && typeof entityId !== "string") {
    throw new TypeError("Invalid notification entity ID.");
  }
};

export const createNotification = ({
  type,
  title,
  message,
  entityType = null,
  entityId = null,
  dedupeKey = null,
} = {}) => {
  const user = getAuthenticatedUser();

  validateNotification({
    type,
    title,
    message,
    entityType,
    entityId,
  });

  if (
    dedupeKey !== null &&
    (typeof dedupeKey !== "string" || !dedupeKey.trim())
  ) {
    throw new TypeError("Invalid notification deduplication key.");
  }

  const notifications = getStoredNotifications();

  if (dedupeKey) {
    const existingNotification = notifications.find(
      (notification) =>
        notification.userId === user.id && notification.dedupeKey === dedupeKey,
    );

    if (existingNotification) {
      return existingNotification;
    }
  }

  const notification = {
    id: createId(),
    userId: user.id,
    type,
    title: title.trim(),
    message: message.trim(),
    entityType,
    entityId,
    dedupeKey,
    isRead: false,
    createdAt: new Date().toISOString(),
    readAt: null,
  };

  notifications.unshift(notification);

  saveNotifications(notifications);

  return notification;
};

export const getNotifications = ({
  filter = "all",
  type = "all",
  limit = null,
} = {}) => {
  const user = getAuthenticatedUser();

  if (!["all", "read", "unread"].includes(filter)) {
    throw new TypeError("Invalid notification filter.");
  }

  let notifications = getStoredNotifications().filter(
    (notification) => notification.userId === user.id,
  );

  if (filter === "read") {
    notifications = notifications.filter((notification) => notification.isRead);
  }

  if (filter === "unread") {
    notifications = notifications.filter(
      (notification) => !notification.isRead,
    );
  }

  if (type !== "all") {
    notifications = notifications.filter(
      (notification) => notification.type === type,
    );
  }

  notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (Number.isInteger(limit) && limit >= 0) {
    notifications = notifications.slice(0, limit);
  }

  return notifications;
};

export const getNotificationById = (notificationId) => {
  if (!notificationId) {
    return null;
  }

  const user = getAuthenticatedUser();

  return (
    getStoredNotifications().find(
      (notification) =>
        notification.id === notificationId && notification.userId === user.id,
    ) || null
  );
};

export const getUnreadNotificationCount = () => {
  return getNotifications({ filter: "unread" }).length;
};

export const markNotificationAsRead = (notificationId) => {
  if (!notificationId) {
    return false;
  }

  const user = getAuthenticatedUser();
  const notifications = getStoredNotifications();

  const index = notifications.findIndex(
    (notification) =>
      notification.id === notificationId && notification.userId === user.id,
  );

  if (index === -1) {
    return false;
  }

  if (notifications[index].isRead) {
    return true;
  }

  notifications[index] = {
    ...notifications[index],
    isRead: true,
    readAt: new Date().toISOString(),
  };

  saveNotifications(notifications);

  return true;
};

export const markAllNotificationsAsRead = () => {
  const user = getAuthenticatedUser();
  const notifications = getStoredNotifications();
  const readAt = new Date().toISOString();

  let updated = false;

  const updatedNotifications = notifications.map((notification) => {
    if (notification.userId !== user.id || notification.isRead) {
      return notification;
    }

    updated = true;

    return {
      ...notification,
      isRead: true,
      readAt,
    };
  });

  if (updated) {
    saveNotifications(updatedNotifications);
  }

  return updated;
};

export const deleteNotification = (notificationId) => {
  if (!notificationId) {
    return false;
  }

  const user = getAuthenticatedUser();
  const notifications = getStoredNotifications();

  const updatedNotifications = notifications.filter(
    (notification) =>
      !(notification.id === notificationId && notification.userId === user.id),
  );

  if (updatedNotifications.length === notifications.length) {
    return false;
  }

  saveNotifications(updatedNotifications);

  return true;
};

export const clearNotifications = () => {
  const user = getAuthenticatedUser();
  const notifications = getStoredNotifications();

  const updatedNotifications = notifications.filter(
    (notification) => notification.userId !== user.id,
  );

  if (updatedNotifications.length === notifications.length) {
    return false;
  }

  saveNotifications(updatedNotifications);

  return true;
};
