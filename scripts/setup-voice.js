/**
 * Fetches the on-device speech recognition model (Moonshine Tiny, MIT licensed, ~32 MB)
 * into the renderer's public folder. Skips files that are already there.
 *
 * Mochi works without it: typing and spoken replies are unaffected, only the mic is off.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REVISION = 'a6da1241cd305dcd64eab1edbd615f2bb9aabb95';
const BASE = `https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/${REVISION}`;
const TARGET = path.resolve(__dirname, '../src/renderer/public/voice/moonshine');

const FILES = [
  ['encoder.onnx', 'onnx/encoder_model_quantized.onnx', 'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a'],
  ['decoder.onnx', 'onnx/decoder_model_merged_quantized.onnx', 'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367'],
  ['tokenizer.json', 'tokenizer.json', '7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f'],
];

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function fetchFile([name, remote, hash]) {
  const dest = path.join(TARGET, name);
  if (fs.existsSync(dest) && sha256(fs.readFileSync(dest)) === hash) return false;

  const res = await fetch(`${BASE}/${remote}`, { signal: AbortSignal.timeout(180000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (sha256(data) !== hash) throw new Error(`${name}: checksum mismatch`);
  fs.writeFileSync(`${dest}.tmp`, data);
  fs.renameSync(`${dest}.tmp`, dest);
  return true;
}

(async () => {
  fs.mkdirSync(TARGET, { recursive: true });
  try {
    const fetched = await Promise.all(FILES.map(fetchFile));
    console.log(fetched.some(Boolean) ? '✓ Voice model downloaded.' : '✓ Voice model ready.');
  } catch (err) {
    // Never block a build or launch on this.
    console.warn(`⚠ Voice model not available (${err.message}). Run "npm run setup:voice" to retry.`);
  }
})();
