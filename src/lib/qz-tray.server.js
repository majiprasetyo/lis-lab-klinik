// Manajemen sertifikat & tanda tangan digital QZ Tray (self-signed RSA-2048, SHA-512).
// Kunci privat disimpan ketat di volume server (DATA_DIR/files/.qz-tray) — tidak pernah
// dikirim ke browser. Sertifikat publik dipasang 1× di QZ Tray Windows agar cetak 0 popup.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isAdmin } from "@/lib/roles";

const DIREKTORI_QZ = () =>
  path.join(process.env.DATA_DIR || "/data", "files", ".qz-tray");
const FILE_CERT = () => path.join(DIREKTORI_QZ(), "override.crt");
const FILE_KEY = () => path.join(DIREKTORI_QZ(), "private-key.pem");

let cachePasangan = null;

// ── Pembentuk DER/ASN.1 minimal untuk X.509 v3 self-signed (tanpa binary openssl) ──

function derPanjang(len) {
  if (len < 0x80) return Buffer.from([len]);
  const bytes = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag, isi) {
  const buf = Buffer.isBuffer(isi) ? isi : Buffer.concat(isi);
  return Buffer.concat([Buffer.from([tag]), derPanjang(buf.length), buf]);
}

const derSeq = (items) => derTag(0x30, items);
const derSet = (items) => derTag(0x31, items);
const derInt = (buf) => {
  let b = Buffer.isBuffer(buf) ? buf : Buffer.from([buf]);
  while (b.length > 1 && b[0] === 0 && (b[1] & 0x80) === 0) b = b.subarray(1);
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0x00]), b]);
  return derTag(0x02, b);
};
const derBitString = (buf) =>
  derTag(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
const derUtf8 = (s) => derTag(0x0c, Buffer.from(s, "utf8"));
const derPrintable = (s) => derTag(0x13, Buffer.from(s, "ascii"));
const derNull = () => Buffer.from([0x05, 0x00]);
const derOid = (nums) => {
  const out = [nums[0] * 40 + nums[1]];
  for (let i = 2; i < nums.length; i += 1) {
    let v = nums[i];
    const enc = [v & 0x7f];
    v >>= 7;
    while (v > 0) {
      enc.unshift(0x80 | (v & 0x7f));
      v >>= 7;
    }
    out.push(...enc);
  }
  return derTag(0x06, Buffer.from(out));
};
const derUtcTime = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  const yy = String(date.getUTCFullYear()).slice(-2);
  const s = `${yy}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(
    date.getUTCHours(),
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  return derTag(0x17, Buffer.from(s, "ascii"));
};

const OID_SHA256_RSA = derSeq([
  derOid([1, 2, 840, 113549, 1, 1, 11]),
  derNull(),
]);

function derName(fields) {
  return derSeq(
    fields.map(([oid, val, printable]) =>
      derSet([
        derSeq([derOid(oid), printable ? derPrintable(val) : derUtf8(val)]),
      ]),
    ),
  );
}

function kePem(der, label) {
  const b64 = der
    .toString("base64")
    .match(/.{1,64}/g)
    .join("\n");
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----\n`;
}

/** Buat pasangan kunci RSA-2048 + sertifikat X.509 v3 berlaku 10 tahun. */
export function buatSertifikatBaru() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const keyPem = privateKey.export({ type: "pkcs8", format: "pem" });

  const serial = crypto.randomBytes(16);
  serial[0] &= 0x7f; // pastikan bilangan positif

  const sekarang = new Date(Date.now() - 3600_000); // mundur 1 jam hindari beda jam PC
  const akhir = new Date(Date.now() + 10 * 365 * 86400_000); // berlaku 10 tahun

  const subject = derName([
    [[2, 5, 4, 6], "ID", true], // C
    [[2, 5, 4, 8], "Jawa Barat", false], // ST
    [[2, 5, 4, 7], "Purwakarta", false], // L
    [[2, 5, 4, 10], "UPTD Labkes Kabupaten Purwakarta", false], // O
    [[2, 5, 4, 3], "LIS Labkes Purwakarta", false], // CN
  ]);

  // Ekstensi X.509 v3 (CA:TRUE + digitalSignature, keyCertSign) agar diterima penuh
  // sebagai root override.crt oleh QZ Tray & Java KeyStore.
  const extBasic = derSeq([
    derOid([2, 5, 29, 19]),
    derTag(0x01, Buffer.from([0xff])), // critical: TRUE
    derTag(0x04, derSeq([derTag(0x01, Buffer.from([0xff]))])), // CA: TRUE
  ]);
  const extUsage = derSeq([
    derOid([2, 5, 29, 15]),
    derTag(0x04, derTag(0x03, Buffer.from([0x02, 0x84]))), // digitalSignature + keyCertSign
  ]);
  const extensions = derTag(0xa3, [derSeq([extBasic, extUsage])]);

  const tbs = derSeq([
    derTag(0xa0, [derInt(2)]), // version v3 (2)
    derInt(serial),
    OID_SHA256_RSA,
    subject, // issuer = subject (self-signed)
    derSeq([derUtcTime(sekarang), derUtcTime(akhir)]),
    subject,
    spki,
    extensions,
  ]);

  const sig = crypto.sign("RSA-SHA256", tbs, privateKey);
  const certDer = derSeq([tbs, OID_SHA256_RSA, derBitString(sig)]);
  const certPem = kePem(certDer, "CERTIFICATE");

  return { certPem, keyPem };
}

function bacaEnvPem(name) {
  const raw = String(process.env[name] || "").trim();
  return raw ? raw.replace(/\\n/g, "\n") : "";
}

function pastikanPasangan() {
  const envCert = bacaEnvPem("QZ_CERT_PEM");
  const envKey = bacaEnvPem("QZ_PRIVATE_KEY_PEM");
  if (envCert && envKey)
    return { certPem: envCert, keyPem: envKey, sumber: "env" };

  if (cachePasangan) return cachePasangan;

  const certPath = FILE_CERT();
  const keyPath = FILE_KEY();
  if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    cachePasangan = {
      certPem: fs.readFileSync(certPath, "utf8"),
      keyPem: fs.readFileSync(keyPath, "utf8"),
      sumber: "file",
    };
    return cachePasangan;
  }

  const baru = buatSertifikatBaru();
  fs.mkdirSync(DIREKTORI_QZ(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(certPath, baru.certPem, { mode: 0o644 });
  fs.writeFileSync(keyPath, baru.keyPem, { mode: 0o600 });
  cachePasangan = { ...baru, sumber: "file" };
  return cachePasangan;
}

/** Kembalikan sertifikat publik & metadata (tanpa kunci privat). */
export async function infoSertifikatQz() {
  const { certPem, sumber } = pastikanPasangan();
  const x509 = new crypto.X509Certificate(certPem);
  return {
    cert_pem: certPem,
    subject: x509.subject.replace(/\n/g, ", "),
    valid_from: x509.validFrom,
    valid_to: x509.validTo,
    fingerprint: x509.fingerprint256,
    sumber,
  };
}

/** Tandatangani tantangan QZ Tray dengan RSA-SHA512 di server. */
export async function tandatanganiQz({ toSign }) {
  const { keyPem } = pastikanPasangan();
  const signer = crypto.createSign("RSA-SHA512");
  signer.update(String(toSign || ""));
  signer.end();
  return { signature: signer.sign(keyPem, "base64") };
}

/** Admin: buat ulang pasangan sertifikat QZ Tray (perlu pasang ulang override.crt di PC loket). */
export async function buatUlangSertifikatQz(base44) {
  const me = await base44.auth.me();
  if (!isAdmin(me))
    throw new Error("Hanya admin yang dapat membuat ulang sertifikat QZ Tray.");
  if (bacaEnvPem("QZ_CERT_PEM") && bacaEnvPem("QZ_PRIVATE_KEY_PEM")) {
    throw new Error(
      "Sertifikat diatur lewat variabel lingkungan (.env), ubah di server.",
    );
  }
  const baru = buatSertifikatBaru();
  fs.mkdirSync(DIREKTORI_QZ(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(FILE_CERT(), baru.certPem, { mode: 0o644 });
  fs.writeFileSync(FILE_KEY(), baru.keyPem, { mode: 0o600 });
  cachePasangan = { ...baru, sumber: "file" };
  return infoSertifikatQz();
}
