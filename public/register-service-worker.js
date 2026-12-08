if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("/service-worker.js", { updateViaCache: "none" }).catch((error) => {
    console.warn("Flight Life offline setup failed", error);
  });
}
