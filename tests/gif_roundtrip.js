const fs = require("fs");
const path = require("path");
const { encodeGif } = require("../template/js/gif.js");

const w = 32;
const h = 24;
function frame(shift) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x * 8 + shift) % 256;
      data[i + 1] = (y * 10) % 256;
      data[i + 2] = 180;
      data[i + 3] = 255;
    }
  }
  return data;
}
const gif = encodeGif([frame(0), frame(40), frame(80)], w, h, 10);
const out = path.join(__dirname, "_tmp_roundtrip.gif");
fs.writeFileSync(out, Buffer.from(gif));
if (gif[0] !== 0x47 || gif[1] !== 0x49 || gif[2] !== 0x46) {
  console.error("missing GIF header");
  process.exit(1);
}
console.log("gif", gif.length);
