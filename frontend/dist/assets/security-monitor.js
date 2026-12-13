(() => {
  const apiBase = "http://localhost:5001/api";
  const pollIntervalMs = 15000;
  const seenScanIds = new Set();
  const seenFirewallIds = new Set();
  let scansInitialized = false;
  let firewallInitialized = false;
  const state = {
    api: "Checking",
    database: "Checking",
    auth: "Sign in to view saved scans and live firewall activity.",
    firewall: "Sign in required",
    firewallMode: "Unknown",
    blockedRequests: null,
    blockedIps: null,
    authFailures: null,
    scans24h: null,
    findings: null,
    critical: null,
    recent: [],
    updatedAt: null,
    error: ""
  };
  let running = false;
  let launcher;
  let panel;
  let statusDot;

  function node(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  }

  function formatTime(value) {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return "Time unavailable";
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  async function getJson(path, token) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch(`${apiBase}${path}`, { headers });
    if (!response.ok) {
      const error = new Error(`Monitoring request failed with HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  function publishActivity(title, body) {
    window.dispatchEvent(new CustomEvent("securecode-notify", { detail: { title, body } }));
  }

  function scanId(scan) {
    return String(scan._id || scan.id || `${scan.filename || "scan"}:${scan.createdAt || ""}`);
  }

  function firewallId(event) {
    return String(event._id || event.id || `${event.rule || "event"}:${event.time || event.timestamp || event.createdAt || ""}`);
  }

  function scanActivity(scans) {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    return scans
      .filter((scan) => new Date(scan.createdAt).getTime() >= since)
      .map((scan) => ({
        id: scanId(scan),
        title: scan.filename || "Security scan",
        detail: `${Array.isArray(scan.findings) ? scan.findings.length : 0} finding(s)`,
        timestamp: new Date(scan.createdAt).getTime(),
        type: "scan"
      }))
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  function firewallActivity(events) {
    return events.map((event) => ({
      id: firewallId(event),
      title: event.type || event.rule || "Firewall event",
      detail: event.action || event.reason || "Request security event",
      timestamp: new Date(event.time || event.timestamp || event.createdAt).getTime(),
      type: "firewall"
    })).sort((a, b) => b.timestamp - a.timestamp);
  }

  function notifyNewActivity(scans, events) {
    if (scansInitialized) {
      scans.forEach((scan) => {
        const id = scanId(scan);
        if (seenScanIds.has(id)) return;
        const count = Array.isArray(scan.findings) ? scan.findings.length : 0;
        publishActivity(
          "New security scan",
          `A scan completed with ${count} finding${count === 1 ? "" : "s"} to review.`
        );
      });
    }
    scans.forEach((scan) => seenScanIds.add(scanId(scan)));
    scansInitialized = true;

    if (firewallInitialized) {
      events.forEach((event) => {
        const id = firewallId(event);
        if (seenFirewallIds.has(id)) return;
        publishActivity("Firewall activity", "New request security activity was recorded.");
      });
    }
    events.forEach((event) => seenFirewallIds.add(firewallId(event)));
    firewallInitialized = true;
  }

  async function poll() {
    if (running) return;
    running = true;
    state.error = "";

    try {
      const health = await getJson("/health");
      state.api = "Connected";
      state.database = health.database || "Unknown";

      let token;
      try {
        token = localStorage.getItem("securecode-token");
      } catch (error) {
        console.error("Could not read the saved sign-in session for live monitoring.", error);
        state.auth = "Unable to access the saved sign-in session.";
        return;
      }

      if (!token) {
        state.auth = "Sign in to view saved scans and live firewall activity.";
        state.firewall = "Sign in required";
        state.scans24h = null;
        state.findings = null;
        state.critical = null;
        state.recent = [];
        return;
      }

      state.auth = "";
      const [statsResult, scansResult, firewallResult, firewallStatusResult] = await Promise.allSettled([
        getJson("/dashboard/stats", token),
        getJson("/scans", token),
        getJson("/firewall/events?limit=10", token),
        getJson("/firewall/status", token)
      ]);

      if (firewallStatusResult.status === "fulfilled") {
        state.firewallMode = firewallStatusResult.value.mode === "monitor" ? "Monitor" : "Blocking";
        state.blockedRequests = firewallStatusResult.value.totalBlockedRequests ?? 0;
        state.blockedIps = firewallStatusResult.value.blockedIpCount ?? 0;
        state.authFailures = firewallStatusResult.value.authFailureEvents ?? 0;
      }

      if (statsResult.status === "fulfilled") {
        state.findings = statsResult.value.vulnerabilities ?? 0;
        state.critical = statsResult.value.critical ?? 0;
      } else {
        state.error = statsResult.reason?.message || "Could not load dashboard statistics.";
      }

      const scans = scansResult.status === "fulfilled" && Array.isArray(scansResult.value)
        ? scansResult.value
        : [];
      if (scansResult.status === "rejected") {
        if (scansResult.reason?.status === 401) {
          try { localStorage.removeItem("securecode-token"); } catch {}
          state.auth = "Your sign-in has expired. Sign in again to resume monitoring.";
        } else {
          state.error = scansResult.reason?.message || "Could not load recent scans.";
        }
      } else {
        state.scans24h = scanActivity(scans).length;
      }

      let events = [];
      if (firewallResult.status === "fulfilled" && Array.isArray(firewallResult.value)) {
        events = firewallResult.value;
        state.firewall = "Live";
      } else if (firewallResult.status === "rejected" && firewallResult.reason?.status === 403) {
        state.firewall = "Admin access required";
      } else if (firewallResult.status === "rejected" && firewallResult.reason?.status === 401) {
        state.firewall = "Sign in required";
      } else {
        state.firewall = "Unavailable";
        state.error = firewallResult.reason?.message || "Could not load firewall activity.";
      }

      notifyNewActivity(scans, events);
      state.recent = [
        ...scanActivity(scans),
        ...firewallActivity(events)
      ].filter((event) => Number.isFinite(event.timestamp)).sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);
    } catch (error) {
      state.api = "Unavailable";
      state.database = "Unknown";
      state.error = error?.message || "Could not reach the monitoring API.";
    } finally {
      state.updatedAt = Date.now();
      running = false;
      render();
    }
  }

  function render() {
    if (!panel) return;
    const isLive = state.api === "Connected";
    statusDot.className = `monitor-status-dot${isLive ? " is-live" : " is-error"}`;

    const header = node("div", "security-monitor-header");
    const titleBlock = node("div", "security-monitor-title");
    titleBlock.append(node("strong", "", "Live security monitor"));
    titleBlock.append(node("span", "", isLive ? "Updates every 15 seconds" : "Monitoring connection unavailable"));
    const controls = node("div", "security-monitor-controls");
    const refresh = node("button", "security-monitor-refresh", "Refresh");
    refresh.type = "button";
    refresh.dataset.monitorAction = "refresh";
    refresh.disabled = running;
    const close = node("button", "security-monitor-close", "×");
    close.type = "button";
    close.dataset.monitorAction = "close";
    close.setAttribute("aria-label", "Close live security monitor");
    controls.append(refresh, close);
    header.append(titleBlock, controls);

    const serviceState = node("div", "security-monitor-services");
    const apiStatus = node("span", "", `API ${state.api}`);
    apiStatus.classList.add(state.api === "Connected" ? "is-good" : "is-bad");
    const databaseStatus = node("span", "", `Database ${state.database}`);
    databaseStatus.classList.add(state.database === "connected" ? "is-good" : "is-bad");
    serviceState.append(apiStatus, databaseStatus);

    const summary = node("div", "security-monitor-summary");
    [
      ["Scans · 24h", state.scans24h],
      ["Findings", state.findings],
      ["Critical", state.critical]
    ].forEach(([label, value]) => {
      const metric = node("div", "security-monitor-metric");
      metric.append(node("span", "", label), node("strong", "", value === null ? "—" : String(value)));
      summary.append(metric);
    });

    const access = node("p", "security-monitor-access", state.auth);
    access.hidden = !state.auth;
    const firewallStatus = node("p", "security-monitor-access", `Firewall telemetry: ${state.firewall}`);
    firewallStatus.hidden = !state.auth && state.firewall === "Live";
    const firewallDetails = node(
      "p",
      "security-monitor-access",
      state.blockedRequests === null
        ? "Firewall mode and blocked-IP metrics are available to administrators."
        : `Firewall mode: ${state.firewallMode} · Blocked requests: ${state.blockedRequests} · Blocked IPs: ${state.blockedIps} · Auth failures: ${state.authFailures}`
    );
    firewallDetails.hidden = !state.auth && state.firewall === "Live";
    const error = node("p", "security-monitor-error", state.error);
    error.hidden = !state.error;

    const activity = node("div", "security-monitor-activity");
    activity.append(node("h3", "", "Recent activity"));
    if (!state.recent.length) {
      activity.append(node("p", "security-monitor-empty", state.auth
        ? "Sign in to load your latest security activity."
        : "No recent scans or firewall events."));
    } else {
      const list = node("ul", "security-monitor-list");
      state.recent.forEach((event) => {
        const row = node("li", `security-monitor-event is-${event.type}`);
        const description = node("div", "security-monitor-event-copy");
        description.append(node("strong", "", event.title));
        description.append(node("span", "", event.detail));
        row.append(description, node("time", "", formatTime(event.timestamp)));
        list.append(row);
      });
      activity.append(list);
    }

    const footer = node("div", "security-monitor-footer", state.updatedAt
      ? `Last checked ${formatTime(state.updatedAt)}`
      : "Checking service status…");

    panel.replaceChildren(header, serviceState, summary, access, firewallStatus, firewallDetails, error, activity, footer);
    if (launcher) launcher.setAttribute("aria-expanded", String(!panel.hidden));
  }

  function createMonitor() {
    const root = node("div", "security-monitor");
    root.id = "securecode-live-security-monitor";
    launcher = node("button", "security-monitor-launcher");
    launcher.type = "button";
    launcher.dataset.monitorAction = "toggle";
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-controls", "securecode-live-security-panel");
    statusDot = node("span", "monitor-status-dot");
    statusDot.setAttribute("aria-hidden", "true");
    launcher.append(statusDot, node("span", "", "Live monitor"));

    panel = node("section", "security-monitor-panel");
    panel.id = "securecode-live-security-panel";
    panel.hidden = true;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Live security activity");
    root.append(launcher, panel);
    document.body.append(root);
    render();
  }

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const action = target.closest("[data-monitor-action]");
    if (action) {
      event.preventDefault();
      if (action.dataset.monitorAction === "toggle") {
        panel.hidden = !panel.hidden;
        action.setAttribute("aria-expanded", String(!panel.hidden));
        render();
      } else if (action.dataset.monitorAction === "close") {
        panel.hidden = true;
        render();
      } else if (action.dataset.monitorAction === "refresh") {
        void poll();
      }
      return;
    }
    if (panel && !panel.hidden && !panel.contains(target) && !target.closest(".security-monitor-launcher")) {
      panel.hidden = true;
      render();
    }
  }

  function start() {
    createMonitor();
    document.addEventListener("click", handleClick, true);
    poll();
    window.setInterval(() => {
      if (!document.hidden) void poll();
    }, pollIntervalMs);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void poll();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
