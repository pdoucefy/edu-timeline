/* eslint-disable no-console */
import { Client } from 'basic-ftp';
import fs from 'node:fs/promises';
import path from 'node:path';

const HOST = 'ftp.coopcvm.com';
const PORT = 21;
const REMOTE_DIR = '/';
const LOCAL_DIR = path.resolve(process.cwd(), 'out');

const getLocalFiles = async (dir: string, baseDir = dir): Promise<string[]> => {
  const entries = await fs.readdir(dir, { withFileTypes: true });

  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) return getLocalFiles(fullPath, baseDir);
      return [path.relative(baseDir, fullPath)];
    }),
  );

  return files.flat();
};

const getRemoteFiles = async (client: Client, dir: string, baseDir = dir): Promise<string[]> => {
  const entries = await client.list(dir);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = `${dir}/${entry.name}`;

    if (entry.isDirectory) {
      const nestedFiles = await getRemoteFiles(client, fullPath, baseDir);

      files.push(...nestedFiles);
    } else if (entry.isFile) {
      files.push(path.relative(baseDir, fullPath));
    }
  }

  return files;
};

/**
 * Deploys the local 'out' directory to the remote FTP server.
 * Usage: npx tsx scripts/deploy.ts '<username>' '<password>'
 */
const deploy = async () => {
  const [username, password] = process.argv.slice(2);

  if (!username || !password) {
    console.error('Usage: npx tsx scripts/deploy.ts <username> <password>');
    process.exit(1);
  }

  const client = new Client();

  try {
    console.log('=== FTP DEPLOYMENT ===\n');

    // Validate local directory
    await fs.access(LOCAL_DIR);

    const localFiles = await getLocalFiles(LOCAL_DIR);

    console.log(`Local directory: ${LOCAL_DIR}`);
    console.log(`Local files: ${localFiles.length}\n`);

    console.log('Connecting to FTP server...');

    await client.access({
      host: HOST,
      port: PORT,
      user: username,
      password,
      secure: false,
    });

    console.log('Connected!\n');

    // Inspect remote directory
    const remoteFiles = await getRemoteFiles(client, REMOTE_DIR);

    console.log(`Remote directory: ${REMOTE_DIR}`);
    console.log(`Remote files: ${remoteFiles.length}\n`);

    // Display deployment summary
    const remoteSet = new Set(remoteFiles);
    const localSet = new Set(localFiles);

    const toUpload = localFiles.filter((file) => !remoteSet.has(file));
    const toOverwrite = localFiles.filter((file) => remoteSet.has(file));
    const toDelete = remoteFiles.filter((file) => !localSet.has(file));

    console.log(`New files: ${toUpload.length}`);
    console.log(`Files to overwrite: ${toOverwrite.length}`);
    console.log(`Obsolete files: ${toDelete.length}\n`);

    // Clean remote directory
    console.log('Removing existing remote directory...');

    await client.removeDir(REMOTE_DIR);
    await client.ensureDir(REMOTE_DIR);

    // Upload local directory
    console.log('Uploading files...');

    await client.uploadFromDir(LOCAL_DIR);

    console.log('\n=== DEPLOYMENT COMPLETE ===');
    console.log(`Successfully deployed ${localFiles.length} files.`);
    console.log('URL: https://coopcvm.com/test');
  } catch (error) {
    console.error('\nDeployment failed:', error);
    process.exitCode = 1;
  } finally {
    client.close();
  }
};

deploy();
