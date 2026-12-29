import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export const tlsDir = path.resolve(import.meta.dirname, "../.cloudflare/e2e");
export const tlsKeyPath = path.join(tlsDir, "tls.key");
export const tlsCertPath = path.join(tlsDir, "tls.crt");
export const tlsCaPath = path.join(tlsDir, "ca.crt");

export function ensureTlsCert() {
  const caKeyPath = path.join(tlsDir, "ca.key");
  const csrPath = path.join(tlsDir, "tls.csr");
  const extPath = path.join(tlsDir, "tls.ext");
  if (
    existsSync(caKeyPath) &&
    existsSync(tlsCaPath) &&
    existsSync(tlsKeyPath) &&
    existsSync(tlsCertPath)
  ) {
    return;
  }
  mkdirSync(tlsDir, { recursive: true });
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      caKeyPath,
      "-out",
      tlsCaPath,
      "-days",
      "2",
      "-subj",
      "/CN=Hub E2E CA",
      "-addext",
      "basicConstraints=critical,CA:TRUE",
      "-addext",
      "keyUsage=critical,keyCertSign,cRLSign",
    ],
    { stdio: "pipe" },
  );
  execFileSync(
    "openssl",
    [
      "req",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      tlsKeyPath,
      "-out",
      csrPath,
      "-subj",
      "/CN=127.0.0.1",
    ],
    { stdio: "pipe" },
  );
  writeFileSync(
    extPath,
    [
      "basicConstraints=critical,CA:FALSE",
      "keyUsage=critical,digitalSignature,keyEncipherment",
      "extendedKeyUsage=serverAuth",
      "subjectAltName=IP:127.0.0.1",
      "authorityKeyIdentifier=keyid,issuer",
      "",
    ].join("\n"),
  );
  execFileSync(
    "openssl",
    [
      "x509",
      "-req",
      "-in",
      csrPath,
      "-CA",
      tlsCaPath,
      "-CAkey",
      caKeyPath,
      "-CAcreateserial",
      "-out",
      tlsCertPath,
      "-days",
      "2",
      "-extfile",
      extPath,
      "-sha256",
    ],
    { stdio: "pipe" },
  );
}
