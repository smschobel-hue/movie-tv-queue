export default {
  env: {
    NEXT_PUBLIC_BUILD_TIMESTAMP: process.env.NEXT_PUBLIC_BUILD_TIMESTAMP || new Date().toISOString(),
    QUEUE_ICON_DIR: process.env.QUEUE_ICON_DIR || "",
    QUEUE_ICON_NAME: process.env.QUEUE_ICON_NAME || "Watch Queue",
  },
};
