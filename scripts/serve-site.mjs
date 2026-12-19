import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const siteDir = path.join(rootDir, "site");
const outputsDir = path.join(rootDir, "outputs");
const port = Number(process.env.PORT || 8787);
const studioPort = Number(process.env.STUDIO_PORT || 7879);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".vf": "application/octet-stream",
  ".srt": "text/plain; charset=utf-8",
};

function discoverBuiltWorks() {
  if (!fs.existsSync(outputsDir)) return [];
  const entries = [];
  for (const slug of fs.readdirSync(outputsDir)) {
    const dir = path.join(outputsDir, slug);
    const manifestPath = path.join(dir, "qa-manifest.json");
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      const aspects = Object.keys(m.masters || {});
      const primary = m.masters?.[aspects[0]] || {};
      const hasCover16 = fs.existsSync(path.join(dir, "cover-16x9.png"));
      const hasCover9 = fs.existsSync(path.join(dir, "cover-9x16.png"));
      const hasMp4 = fs.existsSync(path.join(dir, `${slug}.mp4`));
      const hasVf = fs.existsSync(path.join(dir, `${slug}.vf`));
      const hasSrt = fs.existsSync(path.join(dir, `${slug}.srt`));

      entries.push({
        id: m.story_id || slug,
        slug,
        title: m.title || slug,
        style: m.style || "storybook",
        built_at: m.built_at || null,
        aspects,
        duration: primary.total_duration || 0,
        shot_count: (primary.shots || []).length,
        cover_url: hasCover16
          ? `/outputs/${slug}/cover-16x9.png`
          : hasCover9
            ? `/outputs/${slug}/cover-9x16.png`
            : "./assets/flagship/cover_16x9.png",
        mp4_url: hasMp4 ? `/outputs/${slug}/${slug}.mp4` : null,
        vf_url: hasVf ? `/outputs/${slug}/${slug}.vf` : null,
        srt_url: hasSrt ? `/outputs/${slug}/${slug}.srt` : null,
        scene_url: `/outputs/${slug}/${primary.scene_file || `${slug}.json`}`,
        studio_url: `http://127.0.0.1:${studioPort}/`,
      });
    } catch {
      // Ignore malformed folder
    }
  }
  return entries.sort((a, b) => String(b.built_at || "").localeCompare(String(a.built_at || "")));
}

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);

    if (urlPath === "/api/works") {
      const works = discoverBuiltWorks();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, count: works.length, works }, null, 2));
      return;
    }

    if (urlPath.startsWith("/outputs/")) {
      const relOut = urlPath.slice("/outputs/".length);
      const targetPath = path.resolve(outputsDir, relOut);
      if (
        !targetPath.startsWith(outputsDir) ||
        !fs.existsSync(targetPath) ||
        !fs.statSync(targetPath).isFile()
      ) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Output asset not found");
        return;
      }
      const ext = path.extname(targetPath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(targetPath).pipe(res);
      return;
    }

    const relPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    const filePath = path.resolve(siteDir, relPath);

    if (!filePath.startsWith(siteDir) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`VF-Framework Gallery & Official Site running at http://127.0.0.1:${port}/`);
  });
