const progressKey = "movie-queue:admin-setup";
const resumeDuration = 15 * 60 * 1000;

export function loadProgress() {
  try {
    const progress = JSON.parse(localStorage.getItem(progressKey));
    if (progress?.expires > Date.now() && typeof progress.email === "string"
      && ["verify", "name"].includes(progress.stage)) return progress;
  } catch {
    // Setup can continue when browser storage is unavailable.
  }
  return null;
}

export function saveProgress(stage, email) {
  try {
    if (stage) {
      localStorage.setItem(progressKey, JSON.stringify({ stage, email, expires: Date.now() + resumeDuration }));
    } else {
      localStorage.removeItem(progressKey);
    }
  } catch {
    // Setup can continue when browser storage is unavailable.
  }
}
