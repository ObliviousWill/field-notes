// Encrypts the private area's files into public/crabapple-barn/.
//
//   BARN_PASSWORD='...' node scripts/crabapple-barn/lock.mjs <source folder> [--new]
//
// The source folder stays OUTSIDE this repository, which is public. It holds:
//   site.json   the words on the page and the list of documents
//   docs/       the documents and pictures that site.json names
//   model/      the 3D model: index.html and a/
//
// A normal run opens the existing vault with the password and rewrites only the files
// that changed. --new starts a fresh vault, which is also how to change the password.
// Copies already in Git history still open with the password they were locked with.
import { createHash, randomBytes, webcrypto } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';

const { subtle } = webcrypto;
const repo = fileURLToPath(new URL('../..', import.meta.url));
const out = join(repo, 'public/crabapple-barn');
const data = join(out, 'data');
const ITERATIONS = 4_000_000; // about a second to open; makes guessing slow
const TYPES = {
	'.html': 'text/html', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg',
	'.png': 'image/png', '.pdf': 'application/pdf', '.zip': 'application/zip',
};

const fail = (message) => { console.error(message); process.exit(1); };
const src = process.argv[2] && resolve(process.argv[2]);
const fresh = process.argv.includes('--new');
if (!src || !existsSync(join(src, 'site.json'))) fail('Give the source folder that holds site.json.');
if (!relative(repo, src).startsWith('..')) fail('Keep the source folder outside this repository: it is public.');
if (!process.env.BARN_PASSWORD) fail('Set BARN_PASSWORD.');

// Must match tidy() in public/crabapple-barn/vault.js
const password = process.env.BARN_PASSWORD.normalize('NFKC').toLowerCase()
	.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
if (password.length < 12) fail('Use a longer password. Anyone can download these files and guess for as long as they like.');

const enc = new TextEncoder();
const aes = (raw) => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(key, name, bytes) {
	const iv = randomBytes(12);
	const sealed = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, key, bytes);
	return Buffer.concat([iv, Buffer.from(sealed)]);
}
const unseal = async (key, name, bytes) => Buffer.from(await subtle.decrypt(
	{ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: enc.encode(name) }, key, bytes.subarray(12)));
async function wrapper(salt, iterations) {
	const base = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
	return aes(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256));
}

// The model loads its files by address. Point those loads at the vault instead.
function patchModel(html) {
	const swaps = [
		[/<script type="importmap">.*?<\/script>/, () => '<script src="../vault.js"></script>\n<script>Vault.warm().catch(console.error)</script>\n<script type="importmap">{"imports":{"three":"../three/three.module.min.js","three/addons/":"../three/addons/"}}</script>'],
		["im.src = 'a/' + k + '.webp'", () => "im.src = await Vault.url('model/a/' + k + '.webp')"],
		["im.src = 'a/vol-' + k + '.webp'", () => "im.src = await Vault.url('model/a/vol-' + k + '.webp')"],
		["fetch('a/trees.json')", () => "fetch(await Vault.url('model/a/trees.json'))"],
		["fetch('a/site.json')", () => "fetch(await Vault.url('model/a/site.json'))"],
	];
	for (const [find, put] of swaps) {
		const count = html.split(find).length - 1;
		if (count !== 1) fail(`The model has changed: expected one "${find}", found ${count}. Update patchModel().`);
		html = html.replace(find, put);
	}
	const left = html.match(/(["'`])(?:\.\/)?a\/|https?:\/\/cdn\./);
	if (left) fail(`The model still loads something directly, near: ${html.slice(left.index - 60, left.index + 60)}`);
	return html;
}

// Gather
const site = JSON.parse(readFileSync(join(src, 'site.json'), 'utf8'));
const files = new Map();
const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
for (const doc of [site.hero.file, ...site.docs.map((d) => d.file)]) files.set(doc, readFileSync(join(src, doc)));
for (const path of walk(join(src, 'model'))) files.set(relative(src, path).replaceAll('\\', '/'), readFileSync(path));
files.set('model/index.html', Buffer.from(patchModel(files.get('model/index.html').toString('utf8'))));

// Lighter copies. The model halves most textures on a phone, so make those here and save the
// download. Must match the sizes in the model's texture loader. Text is stored gzipped as well.
const phoneSizes = files.get('model/index.html').toString('utf8').includes("/spray|flora|barn|cloud|books|photo/.test(k) ? 2048 : LITE ? 512 : 1024");
if (!phoneSizes) fail('The model\'s texture sizes have changed. Update the lighter copies.');
await Promise.all([...files].map(async ([path, bytes]) => {
	if (/\.(html|json)$/.test(path)) files.set(`${path}@gz`, gzipSync(bytes, { level: 9 }));
	if (!/^model\/a\/(?!vol-|spray|flora|barn|cloud|books|photo).*\.webp$/.test(path)) return;
	const { width } = await sharp(bytes).metadata();
	if (width <= 512) return;
	const small = await sharp(bytes).resize({ width: 512 }).webp({ quality: 90, smartSubsample: true, effort: 6 }).toBuffer();
	if (small.length < bytes.length * 0.8) files.set(`${path}@phone`, small);
}));

// Open the existing vault, or start one
const headPath = join(out, 'vault.json');
let head, rawKey, key, old = { files: {} };
if (fresh) {
	const salt = randomBytes(16);
	rawKey = randomBytes(32);
	head = { v: 1, kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: salt.toString('base64'),
		key: (await seal(await wrapper(salt, ITERATIONS), 'key', rawKey)).toString('base64') };
	key = await aes(rawKey);
} else {
	if (!existsSync(headPath)) fail('There is no vault yet. Run again with --new.');
	head = JSON.parse(readFileSync(headPath, 'utf8'));
	try {
		rawKey = await unseal(await wrapper(Buffer.from(head.salt, 'base64'), head.iterations), 'key', Buffer.from(head.key, 'base64'));
	} catch { fail('That password does not open the existing vault.'); }
	key = await aes(rawKey);
	old = JSON.parse(await unseal(key, head.manifest, readFileSync(join(data, `${head.manifest}.bin`))));
}

// Write
mkdirSync(data, { recursive: true });
const manifest = { site, files: {} };
const keep = new Set();
let written = 0;
for (const [path, bytes] of files) {
	const type = TYPES[extname(path.split('@')[0])] ?? fail(`Unknown file type: ${path}`);
	const sha = createHash('sha256').update(bytes).digest('hex');
	let entry = old.files[path];
	if (entry?.sha !== sha || !existsSync(join(data, `${entry.id}.bin`))) {
		entry = { id: randomBytes(12).toString('hex'), sha, size: bytes.length, type };
		writeFileSync(join(data, `${entry.id}.bin`), await seal(key, entry.id, bytes));
		written++;
	}
	manifest.files[path] = entry;
	keep.add(`${entry.id}.bin`);
}
head.manifest = randomBytes(12).toString('hex');
writeFileSync(join(data, `${head.manifest}.bin`), await seal(key, head.manifest, Buffer.from(JSON.stringify(manifest))));
keep.add(`${head.manifest}.bin`);
for (const name of readdirSync(data)) if (!keep.has(name)) rmSync(join(data, name));
writeFileSync(headPath, JSON.stringify(head, null, '\t') + '\n');
console.log(`${files.size} files in the vault, ${written} written.`);
