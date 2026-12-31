// A tiny zip writer. PNG files are already compressed, so files are stored as they are.
(function () {
const table = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// files: [{ name, bytes }]. Returns a list of byte arrays for a Blob.
function makeZip(files) {
  const parts = [], index = [];
  let offset = 0;
  const DATE = 0x21; // 1 January 1980, the earliest date a zip can hold.
  for (const { name, bytes } of files) {
    const n = new TextEncoder().encode(name), crc = crc32(bytes);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(12, DATE, true);
    head.setUint32(14, crc, true); head.setUint32(18, bytes.length, true); head.setUint32(22, bytes.length, true);
    head.setUint16(26, n.length, true);
    parts.push(new Uint8Array(head.buffer), n, bytes);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, DATE, true);
    c.setUint32(16, crc, true); c.setUint32(20, bytes.length, true); c.setUint32(24, bytes.length, true);
    c.setUint16(28, n.length, true); c.setUint32(42, offset, true);
    index.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + bytes.length;
  }
  const size = index.reduce((t, p) => t + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return [...parts, ...index, new Uint8Array(end.buffer)];
}
Object.assign(globalThis.Bonewire, { makeZip });
})();
