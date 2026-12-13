(() => {
  const start = () => {
    const root = document.getElementById("root");
    if (!root) return;

    const updateGreeting = () => {
      root.querySelectorAll("h1").forEach((heading) => {
        if (heading.textContent?.trim() === "Good morning, Developer.") {
          heading.textContent = "Welcome, Developer.";
        }
      });
    };

    const observer = new MutationObserver(updateGreeting);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    updateGreeting();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
