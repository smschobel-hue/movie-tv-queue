import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const release = /-rc\.(\d+)$/i.exec(version);
const label = release ? "RC" + release[1] : version;
const environment = ({ production: "Production", preview: "Preview" })[process.env.VERCEL_ENV] || "Local";
const now = new Date();
const options = { timeZone: "America/New_York" };
const date = now.toLocaleDateString("en-US", { ...options, month: "2-digit", day: "2-digit", year: "2-digit" });
const time = now.toLocaleTimeString("en-GB", { ...options, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const caption = label + " " + environment;
const directory = "/build-icons/" + now.getTime();
await mkdir("public" + directory, { recursive: true });
const manifest = JSON.parse(await readFile("public/manifest.webmanifest", "utf8"));
manifest.name += " " + caption + " " + date + " " + time + " ET";
manifest.short_name = `${caption} ${date} ${time} ET`;
if (environment === "Preview") {
  for (const entry of manifest.icons) entry.src = "https://movie-tv-queue.vercel.app" + entry.src;
}
await writeFile("public" + directory + "/manifest.webmanifest", JSON.stringify(manifest));
execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  stdio: "inherit",
  env: { ...process.env, QUEUE_ICON_DIR: directory, QUEUE_ICON_NAME: manifest.short_name, NEXT_PUBLIC_BUILD_TIMESTAMP: now.toISOString() },
});
