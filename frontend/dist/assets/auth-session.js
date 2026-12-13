(() => {
  const key = "securecode-token";
  try {
    const token = localStorage.getItem(key);
    if (!token) return;
    const parts = token.split(".");
    if (parts.length !== 3) {
      localStorage.removeItem(key);
      return;
    }

    const payloadPart = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(payloadPart.padEnd(Math.ceil(payloadPart.length / 4) * 4, "=")));
    if (payload.ver !== 2 || !payload.exp || payload.exp * 1000 <= Date.now()) {
      localStorage.removeItem(key);
    }
  } catch {
    localStorage.removeItem(key);
  }
})();
