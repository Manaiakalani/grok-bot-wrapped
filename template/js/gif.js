/* GIF89a encoder with a 216-color palette and Floyd–Steinberg dither.
   Original code for this project (no third-party image library). */
(function (root) {
  "use strict";

  function palette() {
    var pal = new Uint8Array(256 * 3);
    var i, r, g, b;
    for (r = 0; r < 6; r++) {
      for (g = 0; g < 6; g++) {
        for (b = 0; b < 6; b++) {
          i = (r * 36 + g * 6 + b) * 3;
          pal[i] = Math.round((r * 255) / 5);
          pal[i + 1] = Math.round((g * 255) / 5);
          pal[i + 2] = Math.round((b * 255) / 5);
        }
      }
    }
    return pal;
  }

  var PALETTE = palette();

  function quantize(src, w, h) {
    var n = w * h;
    var r = new Float32Array(n);
    var g = new Float32Array(n);
    var b = new Float32Array(n);
    var i, p;
    for (i = 0, p = 0; i < n; i++, p += 4) {
      r[i] = src[p];
      g[i] = src[p + 1];
      b[i] = src[p + 2];
    }
    var idx = new Uint8Array(n);
    function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
    var y, x, nr, ng, nb, er, eg, eb, j;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        i = y * w + x;
        nr = (clamp(r[i]) * 5 / 255 + 0.5) | 0;
        ng = (clamp(g[i]) * 5 / 255 + 0.5) | 0;
        nb = (clamp(b[i]) * 5 / 255 + 0.5) | 0;
        if (nr > 5) nr = 5;
        if (ng > 5) ng = 5;
        if (nb > 5) nb = 5;
        idx[i] = nr * 36 + ng * 6 + nb;
        er = r[i] - (nr * 255) / 5;
        eg = g[i] - (ng * 255) / 5;
        eb = b[i] - (nb * 255) / 5;
        if (x + 1 < w) {
          j = i + 1;
          r[j] += er * (7 / 16); g[j] += eg * (7 / 16); b[j] += eb * (7 / 16);
        }
        if (y + 1 < h) {
          if (x > 0) {
            j = i + w - 1;
            r[j] += er * (3 / 16); g[j] += eg * (3 / 16); b[j] += eb * (3 / 16);
          }
          j = i + w;
          r[j] += er * (5 / 16); g[j] += eg * (5 / 16); b[j] += eb * (5 / 16);
          if (x + 1 < w) {
            j = i + w + 1;
            r[j] += er * (1 / 16); g[j] += eg * (1 / 16); b[j] += eb * (1 / 16);
          }
        }
      }
    }
    return idx;
  }

  function lzw(indices, minCodeSize) {
    var clear = 1 << minCodeSize;
    var eoi = clear + 1;
    var codeSize = minCodeSize + 1;
    var nextCode = eoi + 1;
    var dict = new Map();
    var out = [];
    var cur = 0;
    var nbits = 0;
    function push(code) {
      cur |= code << nbits;
      nbits += codeSize;
      while (nbits >= 8) {
        out.push(cur & 255);
        cur >>= 8;
        nbits -= 8;
      }
    }
    function reset() {
      dict = new Map();
      codeSize = minCodeSize + 1;
      nextCode = eoi + 1;
    }
    push(clear);
    var prefix = indices[0];
    var i, key, byte;
    for (i = 1; i < indices.length; i++) {
      byte = indices[i];
      key = (prefix << 8) | byte;
      if (dict.has(key)) {
        prefix = dict.get(key);
      } else {
        push(prefix);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
        } else {
          push(clear);
          reset();
        }
        prefix = byte;
      }
    }
    push(prefix);
    push(eoi);
    if (nbits > 0) out.push(cur & 255);
    return out;
  }

  function bytes(parts) {
    var n = 0;
    var i;
    for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n);
    var off = 0;
    for (i = 0; i < parts.length; i++) {
      out.set(parts[i], off);
      off += parts[i].length;
    }
    return out;
  }

  function u16(n) { return new Uint8Array([n & 255, (n >> 8) & 255]); }

  function subBlocks(data) {
    var parts = [];
    var i = 0;
    while (i < data.length) {
      var take = Math.min(255, data.length - i);
      var block = new Uint8Array(take + 1);
      block[0] = take;
      block.set(data.subarray ? data.subarray(i, i + take) : data.slice(i, i + take), 1);
      parts.push(block);
      i += take;
    }
    parts.push(new Uint8Array([0]));
    return parts;
  }

  /**
   * frames: array of RGBA Uint8ClampedArray (or any array-like) of length w*h*4
   * delayCs: frame delay in centiseconds
   * returns Uint8Array GIF bytes
   */
  function encodeGif(frames, w, h, delayCs) {
    if (!frames.length) throw new Error("GIF needs at least one frame");
    var header = bytes([
      new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
      u16(w), u16(h),
      new Uint8Array([0xf7, 0x00, 0x00]),
      PALETTE,
      new Uint8Array([
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00
      ])
    ]);
    var chunks = [header];
    var f, indices, compressed, packed;
    for (f = 0; f < frames.length; f++) {
      indices = quantize(frames[f], w, h);
      compressed = new Uint8Array(lzw(indices, 8));
      packed = [
        new Uint8Array([0x21, 0xf9, 0x04, 0x08, delayCs & 255, (delayCs >> 8) & 255, 0x00, 0x00]),
        new Uint8Array([0x2c]),
        u16(0), u16(0), u16(w), u16(h),
        new Uint8Array([0x00, 0x08])
      ].concat(subBlocks(compressed));
      chunks.push(bytes(packed));
    }
    chunks.push(new Uint8Array([0x3b]));
    return bytes(chunks);
  }

  var api = { encodeGif: encodeGif, quantize: quantize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.WrappedGif = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
