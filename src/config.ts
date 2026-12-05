import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface AdditionalDirMount {
  hostDir: string;
  containerDir: string;
  mountSpec: string;
}

export interface NginxConfig {
  containerName: string;
  imageName: string;
  networkMode: string;
  httpPort: string;
  httpsPort: string;
  baseDir: string;
  nginxConf: string;
  nginxConfD: string;
  logsDir: string;
  letsencryptDir: string;
  sslCertsDir: string;
  wwwRootDir: string;
  additionalDirs: AdditionalDirMount[];
}

function loadDotEnv(envPath: string): Record<string, string> {
  if (!existsSync(envPath)) {
    return {};
  }

  const parsed: Record<string, string> = {};
  const content = readFileSync(envPath, 'utf8');

  for (const rawLine of content.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('export ')) {
      line = line.slice('export '.length).trim();
    }

    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;

    const key = match[1]!;
    let val = match[2]!.trim();

    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    } else {
      val = val.replace(/\s+#.*$/, '').trim();
    }

    parsed[key] = val;
  }

  return parsed;
}

export function parseAdditionalDirs(raw = ''): AdditionalDirMount[] {
  if (!raw.trim()) {
    return [];
  }

  const mounts: AdditionalDirMount[] = [];
  for (const part of raw.split(',')) {
    const entry = part.trim();
    if (!entry) continue;

    const firstColon = entry.indexOf(':');
    let hostDir: string;
    let containerDir: string;
    let mountSpec: string;

    if (firstColon === -1) {
      hostDir = entry;
      containerDir = entry;
      mountSpec = `${hostDir}:${hostDir}:ro`;
    } else {
      hostDir = entry.slice(0, firstColon);
      const rest = entry.slice(firstColon + 1);
      const secondColon = rest.indexOf(':');
      if (secondColon === -1) {
        containerDir = rest;
        mountSpec = `${hostDir}:${containerDir}:ro`;
      } else {
        containerDir = rest.slice(0, secondColon);
        mountSpec = entry;
      }
    }

    if (hostDir && containerDir) {
      mounts.push({ hostDir, containerDir, mountSpec });
    }
  }

  return mounts;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): NginxConfig {
  const initialBaseDir = env.BASE_DIR ?? resolve(__dirname, '..');
  const dotEnv = loadDotEnv(resolve(initialBaseDir, '.env'));
  const get = (key: string): string | undefined =>
    env[key] !== undefined ? env[key] : dotEnv[key];

  const baseDir = get('BASE_DIR') ?? initialBaseDir;

  return {
    containerName: get('CONTAINER_NAME') ?? 'nginx',
    imageName: get('IMAGE_NAME') ?? 'nginx:1.31.10-distroless',
    networkMode: get('NETWORK_MODE') ?? 'host',
    httpPort: get('HTTP_PORT') ?? '80',
    httpsPort: get('HTTPS_PORT') ?? '443',
    baseDir,
    nginxConf: get('NGINX_CONF') ?? resolve(baseDir, 'nginx.conf'),
    nginxConfD: get('NGINX_CONF_D') ?? '/home/ubuntu/nginx.conf.d',
    logsDir: get('LOGS_DIR') ?? resolve(baseDir, 'logs'),
    letsencryptDir: get('LETSENCRYPT_DIR') ?? '/home/ubuntu/letsencrypt',
    sslCertsDir: get('SSL_CERTS_DIR') ?? '/etc/letsencrypt',
    wwwRootDir: get('WWW_ROOT_DIR') ?? '/home/ubuntu/src',
    additionalDirs: parseAdditionalDirs(get('ADDITIONAL_DIRS')),
  };
}

