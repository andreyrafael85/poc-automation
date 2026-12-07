#!/usr/bin/env node
/**
 * 3.9.5 (the owner, 2026-12-04): the partners' master password is encapsulated in the app — any deploy, straight from GitHub
 * with the standard `dt-app deploy`, carries it, and a partner types nothing at deploy. Only its PBKDF2 verifier (a random
 * salt and the derived key) is in the source (`ui/app/config/access.ts`, `MASTER_SALT` / `MASTER_HASH`); the password itself
 * is never written anywhere. This tool rotates it and guards that no build ships without it:
 *
 *   node scripts/master-verifier.mjs set         # new verifier into access.ts — password from PVS_MASTER_PASSWORD, or
 *                                                 # asked twice with hidden input; commit the change to rotate the password
 *   node scripts/master-verifier.mjs verify      # asks for the password (hidden) and says whether it is the one in access.ts;
 *                                                 # nothing is written, nothing is printed but the answer (3.9.8)
 *   node scripts/master-verifier.mjs check-src   # fails when the source holds the placeholder (no master password)
 *   node scripts/master-verifier.mjs check-dist  # fails when the built bundle holds the placeholder
 *
 * The derivation is the app's own (`derive()` in access.ts): PBKDF2-SHA256, the salt string as UTF-8, 600,000 rounds, 256 bits.
 */
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ACCESS = join(ROOT, 'ui/app/config/access.ts');
export const PLACEHOLDER_SALT = '00000000000000000000000000000000';
export const PLACEHOLDER_HASH = '0'.repeat(64);
const ITERATIONS = 600_000;
const MIN_LENGTH = 12;
const SALT_LINE = /const MASTER_SALT = '([0-9a-f]{32})';/;
const HASH_LINE = /const MASTER_HASH = '([0-9a-f]{64})';/;

const die = (message) => {
  console.error(`master-verifier: ${message}`);
  process.exit(1);
};

export function derive(password, salt) {
  return pbkdf2Sync(Buffer.from(password, 'utf8'), Buffer.from(salt, 'utf8'), ITERATIONS, 32, 'sha256').toString('hex');
}

function sourceVerifier(source = readFileSync(ACCESS, 'utf8')) {
  return { salt: SALT_LINE.exec(source)?.[1], hash: HASH_LINE.exec(source)?.[1] };
}

async function ask(prompt) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) die('no PVS_MASTER_PASSWORD and no terminal to ask in — set the variable or run in a terminal.');
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  let value = '';
  return new Promise((resolve) => {
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          stdin.setRawMode(false);
          stdout.write('\n');
          process.exit(130);
        }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function password() {
  const fromEnv = process.env['PVS_MASTER_PASSWORD'];
  if (fromEnv !== undefined && fromEnv !== '') return fromEnv;
  const first = await ask('Nova senha mestra dos parceiros / new partners\' master password: ');
  const second = await ask('Repita / repeat: ');
  if (first !== second) die('the two entries differ — nothing was changed.');
  return first;
}

async function set() {
  const source = readFileSync(ACCESS, 'utf8');
  const current = sourceVerifier(source);
  if (current.salt === undefined || current.hash === undefined) die('MASTER_SALT / MASTER_HASH not found in access.ts.');
  const secret = await password();
  if (secret.length < MIN_LENGTH) die(`the master password must have at least ${MIN_LENGTH} characters — nothing was changed.`);
  const salt = randomBytes(16).toString('hex');
  const hash = derive(secret, salt);
  writeFileSync(ACCESS, source.replace(SALT_LINE, `const MASTER_SALT = '${salt}';`).replace(HASH_LINE, `const MASTER_HASH = '${hash}';`));
  console.log('master-verifier: new verifier written to ui/app/config/access.ts — commit it to rotate the master password.');
}

/** 3.9.8: the owner checks, in his own terminal, that the committed verifier is his password's. Exit 0 when it is. */
async function verify() {
  const { salt, hash } = sourceVerifier();
  if (salt === undefined || hash === undefined) die('MASTER_SALT / MASTER_HASH not found in access.ts.');
  if (salt === PLACEHOLDER_SALT || hash === PLACEHOLDER_HASH) die('access.ts holds the placeholder: there is no master password to compare with.');
  const secret = await ask('Senha mestra dos parceiros / partners\' master password: ');
  if (derive(secret, salt) !== hash) die('NÃO confere / does NOT match: this is not the master password the app carries.');
  console.log('master-verifier: CONFERE / it matches — this is the master password the app carries.');
}

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

function checkSrc() {
  const { salt, hash } = sourceVerifier();
  if (salt === undefined || hash === undefined) die('MASTER_SALT / MASTER_HASH not found in access.ts.');
  if (salt === PLACEHOLDER_SALT || hash === PLACEHOLDER_HASH) die('access.ts holds the placeholder: a build would carry no master password. Run "set".');
  console.log('master-verifier: the source carries the master verifier.');
}

function checkDist() {
  const dist = join(ROOT, 'dist');
  if (!existsSync(dist)) die('no dist/ — build first.');
  const carrying = files(dist).filter((path) => path.endsWith('.js') && readFileSync(path, 'utf8').includes(PLACEHOLDER_HASH));
  if (carrying.length > 0) die(`the build carries the placeholder verifier (${carrying.length} file(s)): partners could not enter with the master password.`);
  console.log('master-verifier: the build carries the master verifier.');
}

// Run as a command only (a test imports `derive`).
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const command = process.argv[2];
  if (command === 'set') await set();
  else if (command === 'verify') await verify();
  else if (command === 'check-src') checkSrc();
  else if (command === 'check-dist') checkDist();
  else die('usage: node scripts/master-verifier.mjs set | verify | check-src | check-dist');
}
