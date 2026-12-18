#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { VF_STUDIO_BIN, assertEngineInstalled } from "./engine.mjs";

assertEngineInstalled();
const res = spawnSync(VF_STUDIO_BIN, process.argv.slice(2), { stdio: "inherit" });
process.exit(res.status ?? 0);
