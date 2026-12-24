// Container build only: downloads the NER model (DEC-025) and verifies every file against the
// SHA-256 of the copy verified locally on 2026-12-24 (model.onnx also matched the Hub LFS oid).
// Any mismatch or failed download stops the build, so an image never ships a different model.
// Usage: node fetch-model.mjs <target-dir>
import { createHash } from "node:crypto";
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const REPO = "Xenova/bert-base-multilingual-cased-ner-hrl";
const BASE = `https://huggingface.co/${REPO}/resolve/main`;
const FILES = {
  "config.json": "7aa891abae067f95a40f5e2005b3de44824a083f256802934a993d301ec25076",
  "special_tokens_map.json": "b6d346be366a7d1d48332dbc9fdf3bf8960b5d879522b7799ddba59e76237ee3",
  "tokenizer.json": "bf1b59b7b11c95f194f51708d918eea378e09d05f84c0e1656dc5180e8117088",
  "tokenizer_config.json": "e6f3b96db926a37d4039995fbf5ad17de158dfb8f6343d607e4dbaad18d75f5a",
  "vocab.txt": "fe0fda7c425b48c516fc8f160d594c8022a0808447475c1a7c6d6479763f310c",
  "onnx/model.onnx": "bfadba12b572b46c192cd5888c20c833fa7f7cdee9d20676227690c61e635a29",
};

const target = process.argv[2];
if (!target) throw new Error("usage: node fetch-model.mjs <target-dir>");

for (const [file, expected] of Object.entries(FILES)) {
  const out = join(target, file);
  mkdirSync(dirname(out), { recursive: true });
  const res = await fetch(`${BASE}/${file}`, { redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`download failed: ${file} (HTTP ${res.status})`);
  const hash = createHash("sha256");
  const tap = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      cb(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(res.body), tap, createWriteStream(out));
  const actual = hash.digest("hex");
  if (actual !== expected) throw new Error(`checksum mismatch: ${file}`);
  process.stdout.write(`verified ${file}\n`);
}
