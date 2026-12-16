import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface HostCertificate {
  certPath: string;
  keyPath: string;
  certPem: string;
  keyPem: string;
  /** SHA-256 of the DER leaf certificate, 64 lowercase hex characters. */
  fingerprint: string;
}

/**
 * Load or generate the self-signed P-256 identity for `agentbell/<host_id>`.
 * The private key is written with 0600 permissions. OpenSSL is used only for
 * X.509 construction; the fingerprint is computed by Node from the DER bytes.
 */
export function ensureHostCertificate(dataDir: string, hostId: string): HostCertificate {
  const identityDir = join(dataDir, 'identity');
  mkdirSync(identityDir, { recursive: true, mode: 0o700 });
  const certPath = join(identityDir, 'host.crt');
  const keyPath = join(identityDir, 'host.key');
  let usable = false;

  if (existsSync(certPath) && existsSync(keyPath)) {
    try {
      const existing = new X509Certificate(readFileSync(certPath));
      usable = existing.subject.includes(`CN=agentbell/${hostId}`) && Date.parse(existing.validTo) > Date.now();
    } catch {
      usable = false;
    }
  }

  if (!usable) {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:prime256v1',
        '-nodes',
        '-keyout',
        keyPath,
        '-out',
        certPath,
        '-days',
        '3650',
        '-subj',
        `/CN=agentbell\\/${hostId}`,
      ],
      { stdio: 'ignore' },
    );
  }

  chmodSync(keyPath, 0o600);
  const certPem = readFileSync(certPath, 'utf8');
  const keyPem = readFileSync(keyPath, 'utf8');
  const fingerprint = new X509Certificate(certPem).fingerprint256.replace(/:/g, '').toLowerCase();
  return { certPath, keyPath, certPem, keyPem, fingerprint };
}
