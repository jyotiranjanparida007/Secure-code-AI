(() => {
  const storageKey = "securecode-notifications";
  const maxNotifications = 40;
  const seenToasts = new WeakMap();
  const seenResults = new WeakMap();
  let notifications = loadNotifications();
  let panel;
  let lastFindingCount = 0;

  function loadNotifications() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new TypeError("Notification history must be an array");
      return parsed.filter((item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.body === "string" &&
        typeof item.createdAt === "number" &&
        typeof item.read === "boolean"
      ).slice(0, maxNotifications);
    } catch (error) {
      console.error("Could not load SecureCode AI notification history.", error);
      return [];
    }
  }

  function saveNotifications() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(notifications));
    } catch (error) {
      console.error("Could not save SecureCode AI notification history.", error);
    }
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function unreadCount() {
    return notifications.filter((item) => !item.read).length;
  }

  function findBell() {
    return [...document.querySelectorAll("button.icon-btn")].find((button) =>
      button.querySelector(".lucide-bell")
    );
  }

  function syncBell() {
    const bell = findBell();
    if (!bell) return;
    const unread = unreadCount();
    const dot = bell.querySelector(".notify-dot");
    if (dot) {
      dot.style.display = unread ? "block" : "none";
      dot.setAttribute("aria-hidden", "true");
    }
    bell.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
    bell.setAttribute("aria-expanded", String(Boolean(panel && !panel.hidden)));
    bell.setAttribute("title", unread ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "Notifications");
  }

  function addNotification(title, body) {
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: cleanText(title).slice(0, 90),
      body: cleanText(body).slice(0, 240),
      createdAt: Date.now(),
      read: false
    };
    if (!item.title || !item.body) return;

    notifications = [item, ...notifications].slice(0, maxNotifications);
    saveNotifications();
    syncBell();
    if (panel && !panel.hidden) renderPanel();

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(item.title, { body: item.body, tag: `securecode-${item.id}` });
      } catch (error) {
        console.error("Could not show a browser notification.", error);
      }
    }
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function browserAlertStatus() {
    if (!("Notification" in window)) {
      return { text: "Browser alerts are unavailable; in-app notifications still work.", canEnable: false };
    }
    if (Notification.permission === "granted") {
      return { text: "Browser alerts are enabled.", canEnable: false };
    }
    if (Notification.permission === "denied") {
      return { text: "Browser alerts are blocked. Allow them in this site's browser settings.", canEnable: false };
    }
    return { text: "Get an optional browser alert when scans and actions finish.", canEnable: true };
  }

  function renderPanel() {
    if (!panel) return;
    panel.replaceChildren();

    const header = element("div", "notification-panel-header");
    const heading = element("div", "notification-panel-title");
    heading.append(element("h2", "", "Notifications"));
    heading.append(element("span", "", `${unreadCount()} unread`));

    const actions = element("div", "notification-panel-actions");
    const markRead = element("button", "notification-action", "Mark all read");
    markRead.type = "button";
    markRead.dataset.notificationAction = "read-all";
    markRead.disabled = unreadCount() === 0;
    const close = element("button", "notification-close", "×");
    close.type = "button";
    close.dataset.notificationAction = "close";
    close.setAttribute("aria-label", "Close notifications");
    actions.append(markRead, close);
    header.append(heading, actions);

    const status = element("div", "notification-browser-status");
    const alertStatus = browserAlertStatus();
    status.append(element("span", "", alertStatus.text));
    if (alertStatus.canEnable) {
      const enable = element("button", "notification-action notification-enable", "Enable browser alerts");
      enable.type = "button";
      enable.dataset.notificationAction = "enable-alerts";
      status.append(enable);
    }

    const list = element("div", "notification-list");
    list.setAttribute("aria-live", "polite");
    if (!notifications.length) {
      const empty = element("div", "notification-empty");
      empty.append(element("strong", "", "No notifications yet"));
      empty.append(element("span", "", "Scan results and workspace activity will appear here."));
      list.append(empty);
    } else {
      notifications.forEach((item) => {
        const row = element("button", `notification-entry${item.read ? "" : " is-unread"}`);
        row.type = "button";
        row.dataset.notificationId = item.id;
        const marker = element("span", "notification-marker");
        marker.setAttribute("aria-hidden", "true");
        const content = element("span", "notification-content");
        content.append(element("strong", "", item.title));
        content.append(element("span", "", item.body));
        const time = element("time", "notification-time", new Date(item.createdAt).toLocaleString());
        row.append(marker, content, time);
        list.append(row);
      });
    }

    panel.append(header, status, list);
    syncBell();
  }

  function createPanel() {
    if (panel) return panel;
    panel = element("section", "notification-panel");
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Notifications");
    document.body.append(panel);
    renderPanel();
    return panel;
  }

  function togglePanel() {
    const bell = findBell();
    const currentPanel = createPanel();
    currentPanel.hidden = !currentPanel.hidden;
    if (!currentPanel.hidden) {
      renderPanel();
      currentPanel.querySelector(".notification-action:not(:disabled)")?.focus();
    }
    if (bell) {
      bell.setAttribute("aria-expanded", String(!currentPanel.hidden));
    }
  }

  function setAllRead() {
    notifications = notifications.map((item) => ({ ...item, read: true }));
    saveNotifications();
    renderPanel();
    syncBell();
  }

  async function enableBrowserAlerts() {
    try {
      const permission = await Notification.requestPermission();
      renderPanel();
      if (permission === "granted") {
        addNotification("Browser alerts enabled", "You'll receive alerts for new scans and workspace activity.");
      }
    } catch (error) {
      console.error("Could not request browser notification permission.", error);
      renderPanel();
    }
  }

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const bell = target.closest("button.icon-btn");
    if (bell && bell.querySelector(".lucide-bell")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      togglePanel();
      return;
    }

    const action = target.closest("[data-notification-action]");
    if (action) {
      event.preventDefault();
      event.stopPropagation();
      if (action.dataset.notificationAction === "close") {
        panel.hidden = true;
        syncBell();
      } else if (action.dataset.notificationAction === "read-all") {
        setAllRead();
      } else if (action.dataset.notificationAction === "enable-alerts") {
        void enableBrowserAlerts();
      }
      return;
    }

    const entry = target.closest("[data-notification-id]");
    if (entry) {
      notifications = notifications.map((item) =>
        item.id === entry.dataset.notificationId ? { ...item, read: true } : item
      );
      saveNotifications();
      renderPanel();
      return;
    }

    if (panel && !panel.hidden && !panel.contains(target)) {
      panel.hidden = true;
      syncBell();
    }
  }

  function collectAppActivity() {
    document.querySelectorAll(".toast").forEach((toast) => {
      const message = cleanText(toast.textContent).replace(/×/g, "").trim();
      if (!message || /^you are all caught up$/i.test(message)) return;
      if (seenToasts.get(toast) === message) return;
      seenToasts.set(toast, message);
      const title = /error|failed|invalid|unable|denied/i.test(message)
        ? "Action needs attention"
        : /scan|finding|vulnerab|review/i.test(message)
          ? "Security activity"
          : "Workspace update";
      addNotification(title, message);
    });

    document.querySelectorAll(".scan-result").forEach((result) => {
      const text = cleanText(result.textContent);
      if (!text || seenResults.get(result) === text) return;
      seenResults.set(result, text);
      addNotification("Code result updated", "A new code analysis or generated result is ready to review.");
    });

    const findingCount = document.querySelectorAll(".finding, .finding-row").length;
    if (findingCount > lastFindingCount) {
      const added = findingCount - lastFindingCount;
      addNotification(
        "Security findings detected",
        `A scan surfaced ${added} new finding${added === 1 ? "" : "s"} to review.`
      );
    }
    lastFindingCount = findingCount;
    syncBell();
  }

  function seedExistingActivity() {
    document.querySelectorAll(".toast").forEach((toast) => {
      seenToasts.set(toast, cleanText(toast.textContent).replace(/×/g, "").trim());
    });
    document.querySelectorAll(".scan-result").forEach((result) => {
      seenResults.set(result, cleanText(result.textContent));
    });
    lastFindingCount = document.querySelectorAll(".finding, .finding-row").length;
  }

  function start() {
    if (!document.body) return;
    seedExistingActivity();
    syncBell();
    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && panel && !panel.hidden) {
        panel.hidden = true;
        syncBell();
      }
    });
    window.addEventListener("securecode-notify", (event) => {
      const detail = event.detail || {};
      addNotification(detail.title || "Workspace update", detail.body || "A new app event occurred.");
    });

    new MutationObserver(collectAppActivity).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
    collectAppActivity();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
