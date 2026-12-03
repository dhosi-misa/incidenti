import fs from "node:fs";
import path from "node:path";

const FEED_URL = "https://cityalert.live/api/incidents?region=serbia&format=json";
const TARGET_HTML = path.resolve(process.cwd(), "index.html");
const SEED_REGEX =
  /<script\s+id=["']cityalert-seed["']\s+type=["']application\/json["'][^>]*>[\s\S]*?<\/script>/i;

async function main() {
  if (!fs.existsSync(TARGET_HTML)) {
    throw new Error(`Target HTML file not found at ${TARGET_HTML}`);
  }

  const response = await fetch(FEED_URL, {
    headers: {
      "User-Agent": "SerbiaAlertGitHubAction/1.0 (+https://cityalert.live/countries/serbia)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`CityAlert returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (!Array.isArray(payload?.incidents) || payload.incidents.length === 0) {
    throw new Error("CityAlert payload missing incidents array");
  }

  const normalizedPayload = {
    ...payload,
    meta: {
      ...(payload.meta || {}),
      fetchedAt: payload.meta?.fetchedAt || new Date().toISOString(),
    },
  };

  const safeJson = JSON.stringify(normalizedPayload).replace(
    /<\/script/gi,
    "<\\/script"
  );
  const seedTag = `<script id="cityalert-seed" type="application/json">${safeJson}</script>`;

  let html = fs.readFileSync(TARGET_HTML, "utf8");
  if (SEED_REGEX.test(html)) {
    html = html.replace(SEED_REGEX, () => seedTag);
  } else if (html.includes("</body>")) {
    html = html.replace("</body>", () => `${seedTag}\n  </body>`);
  } else {
    throw new Error("Could not locate </body> or existing seed tag in index.html");
  }

  fs.writeFileSync(TARGET_HTML, html, "utf8");
  console.log(
    `Updated ${TARGET_HTML} with ${normalizedPayload.incidents.length} incidents (fetchedAt: ${normalizedPayload.meta.fetchedAt})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
