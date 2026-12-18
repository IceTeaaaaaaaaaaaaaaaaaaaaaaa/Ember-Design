// Builds FigCraft's engine (crates/ember-wasm) to WebAssembly and writes the JS bindings to
// src/engine/pkg. Needs the wasm32-unknown-unknown target and wasm-bindgen-cli 0.2.129.
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join, delimiter } from "node:path";

const env = { ...process.env, PATH: join(homedir(), ".cargo", "bin") + delimiter + process.env.PATH };
const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit", env });
const profile = process.argv.includes("--small") ? "web-release" : "release";
run("cargo", ["build", "-p", "ember-wasm", "--target", "wasm32-unknown-unknown", "--profile", profile]);
run("wasm-bindgen", [
  "--target", "web",
  "--out-dir", "src/engine/pkg",
  `target/wasm32-unknown-unknown/${profile}/ember_wasm.wasm`,
]);
