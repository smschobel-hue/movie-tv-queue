import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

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
const artwork = await sharp("app/Icon.png").resize(512, 512).png().toBuffer();
const overlay = Buffer.from(`<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
<rect y="231" width="512" height="281" fill="#152c52"/>
<g text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-weight="bold" fill="white">
<text x="256" y="310" font-size="65">${caption}</text>
<text x="256" y="392" font-size="73">${date}</text>
<text x="256" y="467" font-size="66">${time} ET</text>
</g></svg>`);
const icon = await sharp(artwork).composite([{ input: overlay }]).png().toBuffer();
for (const size of [152, 167, 180, 192, 512]) {
  await sharp(icon).resize(size).png().toFile("public" + directory + "/" + size + ".png");
}
const manifest = JSON.parse(await readFile("public/manifest.webmanifest", "utf8"));
manifest.name += " " + caption + " " + date + " " + time + " ET";
manifest.short_name = "Queue " + caption;
for (const entry of manifest.icons) entry.src = directory + "/" + parseInt(entry.sizes, 10) + ".png";
await writeFile("public" + directory + "/manifest.webmanifest", JSON.stringify(manifest));
execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  stdio: "inherit",
  env: { ...process.env, QUEUE_ICON_DIR: directory, QUEUE_ICON_NAME: manifest.short_name, NEXT_PUBLIC_BUILD_TIMESTAMP: now.toISOString() },
});
