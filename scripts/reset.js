#!/usr/bin/env node
/*
  Dev reset script: drops MongoDB database and cleans local artifacts
  - DB: nexusplay_realestate
  - Deletes: uploads/, logs/
  - Removes: build/contract-addresses.json and backend/build/contract-addresses.json (if present)
  Leaves contract build artifacts intact.
*/

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');

async function rmrf(p) {
  try {
    await fsp.rm(p, { recursive: true, force: true });
    console.log(`✔ Deleted ${p}`);
  } catch (e) {
    // ignore
  }
}

async function rmfile(p) {
  try {
    await fsp.unlink(p);
    console.log(`✔ Removed file ${p}`);
  } catch (e) {
    // ignore
  }
}

async function main() {
  const root = path.resolve(__dirname, '..');
  const uploads = path.join(root, 'uploads');
  const logs = path.join(root, 'logs');
  const buildAddr = path.join(root, 'build', 'contract-addresses.json');
  const backendBuildAddr = path.join(root, 'backend', 'build', 'contract-addresses.json');

  console.log('--- NexusPlay Dev Reset ---');
  console.log('1) Dropping MongoDB database (nexusplay_realestate)');
  try {
    const uri = 'mongodb://127.0.0.1:27017/nexusplay_real_estate';
    // Note: server uses nexusplay_realestate (no extra _). Drop both for safety.
    const uris = [
      'mongodb://127.0.0.1:27017/nexusplay_realestate',
      'mongodb://127.0.0.1:27017/nexusplay_real_estate'
    ];
    for (const u of uris) {
      try {
        await mongoose.connect(u, { serverSelectionTimeoutMS: 1500 });
        await mongoose.connection.dropDatabase();
        console.log(`✔ Dropped DB at ${u}`);
      } catch (e) {
        // ignore if not present or mongod not running
      } finally {
        try { await mongoose.disconnect(); } catch {}
      }
    }
  } catch (e) {
    console.warn('⚠️  Could not drop database:', e.message);
  }

  console.log('2) Cleaning local folders');
  await rmrf(uploads);
  await rmrf(logs);

  console.log('3) Removing contract address files');
  await rmfile(buildAddr);
  await rmfile(backendBuildAddr);

  console.log('Reset complete.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
