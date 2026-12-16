/* Store-only ZIP (no compression). Enough for a folder of PNG cards. */
(function (root) {
  "use strict";
  var table = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function u16(n) { return [n & 255, (n >> 8) & 255]; }
  function u32(n) { return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]; }
  function concat(parts) {
    var len = 0;
    parts.forEach(function (p) { len += p.length; });
    var out = new Uint8Array(len);
    var off = 0;
    parts.forEach(function (p) { out.set(p, off); off += p.length; });
    return out;
  }
  function zipStore(files) {
    var locals = [];
    var centrals = [];
    var offset = 0;
    files.forEach(function (file) {
      var name = new TextEncoder().encode(file.name);
      var data = file.data;
      var crc = crc32(data);
      var local = concat([
        new Uint8Array([0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0].concat(u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0))),
        name,
        data
      ]);
      var central = concat([
        new Uint8Array([0x50, 0x4b, 0x01, 0x02, 20, 0, 20, 0, 0, 0].concat(u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset))),
        name
      ]);
      locals.push(local);
      centrals.push(central);
      offset += local.length;
    });
    var centralBlob = concat(centrals);
    var end = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0].concat(
      u16(files.length), u16(files.length), u32(centralBlob.length), u32(offset), u16(0)
    ));
    return concat(locals.concat([centralBlob, end]));
  }
  var api = { zipStore: zipStore, crc32: crc32 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.WrappedZip = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
