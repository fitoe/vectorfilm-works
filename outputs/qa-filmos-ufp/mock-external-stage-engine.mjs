import fs from "node:fs";
import path from "node:path";
const argv = process.argv.slice(2);
const ufpDir = argv[argv.indexOf("--ufp") + 1];
const outDir = argv[argv.indexOf("--out") + 1];
const manifest = JSON.parse(fs.readFileSync(path.join(ufpDir, "ufp.manifest.json"), "utf8"));
const cfir = JSON.parse(fs.readFileSync(path.join(ufpDir, manifest.files.film_ir), "utf8"));
const rendered = cfir.shots.map((s) => ({ shot_id: s.id, clip: `${s.id}.mp4`, visemes: s.acting[0]?.lip_sync_visemes?.length || 0 }));
fs.writeFileSync(path.join(outDir, "render-receipt.json"), JSON.stringify({ ok: true, engine: "mock-standalone-engine", shots_rendered: rendered.length, rendered }, null, 2));
