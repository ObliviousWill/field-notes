// Encrypts the private area's files into public/crabapple-barn/.
//
//   BARN_PASSWORD='...' node scripts/crabapple-barn/lock.mjs <source folder> [--new]
//
// The source folder stays OUTSIDE this repository, which is public. It holds:
//   site.json   the words on the page and the list of documents
//   docs/       the documents and pictures that site.json names
//   model/      the 3D model: index.html and a/
//   own/        optional second layer with its own password and key, for the owner only:
//               site.json, docs/ and models/<id>/. Set BARN_OWN_PASSWORD as well.
//
// The first password opens the first layer and can't show that layer's holder any name, title
// or file from the second. The second password opens both. A file that is the same in both
// layers is stored once.
//
// A normal run opens the existing vault with the password and rewrites only the files
// that changed. --new starts a fresh vault, which is also how to change the password.
// --new-own does the same for the second layer alone. Copies already in Git history still open with the password they were locked with.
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
	'.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const fail = (message) => { console.error(message); process.exit(1); };
const src = process.argv[2] && resolve(process.argv[2]);
const fresh = process.argv.includes('--new');
if (!src || !existsSync(join(src, 'site.json'))) fail('Give the source folder that holds site.json.');
if (!relative(repo, src).startsWith('..')) fail('Keep the source folder outside this repository: it is public.');
if (!process.env.BARN_PASSWORD) fail('Set BARN_PASSWORD.');

// Must match tidy() in public/crabapple-barn/vault.js
const tidy = (s) => s.normalize('NFKC').toLowerCase()
	.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const password = tidy(process.env.BARN_PASSWORD);
if (password.length < 12) fail('Use a longer password. Anyone can download these files and guess for as long as they like.');

const headPath = join(out, 'vault.json');
const existing = existsSync(headPath) ? JSON.parse(readFileSync(headPath, 'utf8')) : null;
const ownSrc = join(src, 'own');
const hasOwn = existsSync(join(ownSrc, 'site.json'));
const freshOwn = fresh || process.argv.includes('--new-own') || !existing?.own;
if (existing?.own && !hasOwn) fail('The vault has a second layer, so the source folder needs own/ as well.');
const ownPassword = tidy(process.env.BARN_OWN_PASSWORD ?? '');
if (hasOwn && ownPassword.split('-').length < 5) fail('Set BARN_OWN_PASSWORD to five or more words.');
if (hasOwn && ownPassword === password) fail('The two passwords must differ.');

const enc = new TextEncoder();
const aes = (raw) => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(key, name, bytes) {
	const iv = randomBytes(12);
	const sealed = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, key, bytes);
	return Buffer.concat([iv, Buffer.from(sealed)]);
}
const unseal = async (key, name, bytes) => Buffer.from(await subtle.decrypt(
	{ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: enc.encode(name) }, key, bytes.subarray(12)));
async function wrapper(secret, salt, iterations) {
	const base = await subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
	return aes(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256));
}

// The model loads its files by address. Point those loads at the vault instead.
function patchModel(html, dir) {
	const swaps = [
		[/<script type="importmap">.*?<\/script>/, () => '<script src="../vault.js"></script>\n<script>Vault.warm(' + (dir === 'model/' ? '' : JSON.stringify(dir)) + ').catch(console.error)</script>\n<script type="importmap">{"imports":{"three":"../three/three.module.min.js","three/addons/":"../three/addons/"}}</script>'],
		["im.src = 'a/' + k + '.webp'", () => `im.src = await Vault.url('${dir}a/' + k + '.webp')`],
		["im.src = 'a/vol-' + k + '.webp'", () => `im.src = await Vault.url('${dir}a/vol-' + k + '.webp')`],
		["fetch('a/trees.json')", () => `fetch(await Vault.url('${dir}a/trees.json'))`],
		["fetch('a/site.json')", () => `fetch(await Vault.url('${dir}a/site.json'))`],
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

// Gather. Model folders are stored as model/ in the first layer and models/<id>/ in the second.
const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
async function gather(from, docs, models) {
	const files = new Map();
	for (const doc of docs) files.set(doc, readFileSync(join(from, doc)));
	for (const dir of models) {
		for (const path of walk(join(from, dir))) files.set(relative(from, path).replaceAll('\\', '/'), readFileSync(path));
		const html = patchModel(files.get(`${dir}index.html`).toString('utf8'), dir);
		files.set(`${dir}index.html`, Buffer.from(html));
		if (!html.includes('/spray|flora|barn|cloud|books|photo/.test(k) ? 2048 : LITE ? 512 : 1024'))
			fail("The model's texture sizes have changed. Update the lighter copies.");
	}
	// Lighter copies. The model halves most textures on a phone, so make those here and save the
	// download. Must match the sizes in the model's texture loader. Text is stored gzipped as well.
	await Promise.all([...files].map(async ([path, bytes]) => {
		if (/\.(html|json)$/.test(path)) files.set(`${path}@gz`, gzipSync(bytes, { level: 9 }));
		if (!/^models?\/(.+\/)?a\/(?!vol-|spray|flora|barn|cloud|books|photo).*\.webp$/.test(path)) return;
		const { width } = await sharp(bytes).metadata();
		if (width <= 512) return;
		const small = await sharp(bytes).resize({ width: 512 }).webp({ quality: 90, smartSubsample: true, effort: 6 }).toBuffer();
		if (small.length < bytes.length * 0.8) files.set(`${path}@phone`, small);
	}));
	return files;
}

// Open a layer that is already there, or start one
async function openLayer(part, secret, label, isNew) {
	const wrap = await wrapper(secret, Buffer.from(head.salt, 'base64'), head.iterations);
	if (isNew) {
		const raw = randomBytes(32);
		part.key = (await seal(wrap, label, raw)).toString('base64');
		return { raw, key: await aes(raw), old: { files: {} } };
	}
	let raw;
	try {
		raw = await unseal(wrap, label, Buffer.from(part.key, 'base64'));
	} catch { fail(`That password does not open the existing ${label === 'key' ? 'vault' : 'second layer'}.`); }
	const key = await aes(raw);
	return { raw, key, old: JSON.parse(await unseal(key, part.manifest, readFileSync(join(data, `${part.manifest}.bin`)))) };
}

mkdirSync(data, { recursive: true });
const keep = new Set();
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function writeLayer(part, { key, old }, files, rest, same = new Map()) {
	const manifest = { ...rest, files: {} };
	let written = 0;
	let reused = 0;
	for (const [path, bytes] of files) {
		const type = TYPES[extname(path.split('@')[0])] ?? fail(`Unknown file type: ${path}`);
		const sha = digest(bytes);
		if (same.has(type + sha)) {
			manifest.files[path] = { ref: same.get(type + sha) };
			reused++;
			continue;
		}
		let entry = old.files[path];
		if (entry?.sha !== sha || !existsSync(join(data, `${entry.id}.bin`))) {
			entry = { id: randomBytes(12).toString('hex'), sha, size: bytes.length, type };
			writeFileSync(join(data, `${entry.id}.bin`), await seal(key, entry.id, bytes));
			written++;
		}
		manifest.files[path] = entry;
		keep.add(`${entry.id}.bin`);
	}
	const steady = (m) => JSON.stringify({ ...m, files: Object.entries(m.files).map(([p, f]) => [p, f.ref ?? f.sha]).sort() });
	if (!part.manifest || steady(manifest) !== steady(old)) {
		part.manifest = randomBytes(12).toString('hex');
		writeFileSync(join(data, `${part.manifest}.bin`), await seal(key, part.manifest, Buffer.from(JSON.stringify(manifest))));
	}
	keep.add(`${part.manifest}.bin`);
	console.log(`${files.size} files, ${written} written, ${reused} already in the first layer.`);
	return manifest;
}

if (!fresh && !existing) fail('There is no vault yet. Run again with --new.');
const head = fresh
	? { v: 1, kdf: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: randomBytes(16).toString('base64') }
	: existing;
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

const site = json(join(src, 'site.json'));
const first = await openLayer(head, password, 'key', fresh);
const shared = await writeLayer(head, first,
	await gather(src, [site.hero.file, ...site.docs.map((d) => d.file)], ['model/']), { site });

if (hasOwn) {
	const own = json(join(ownSrc, 'site.json'));
	const items = own.sections.flatMap((s) => s.items);
	for (const { shared: path } of items) if (path && !site.docs.some((d) => d.file === path)) fail(`own/site.json shares a missing file: ${path}`);
	const docs = items.flatMap((i) => [i.file, i.also?.file, ...(i.files ?? []).map((f) => f.file)]).filter(Boolean);
	const models = own.models.filter((m) => !m.shared);
	const files = await gather(ownSrc, [...docs, ...models.map((m) => m.image)], models.map((m) => `models/${m.id}/`));
	for (const path of files.keys()) if (shared.files[path]) fail(`Both layers have a file called ${path}.`);
	if (freshOwn) head.own = {};
	const second = await openLayer(head.own, ownPassword, 'own-key', freshOwn);
	await writeLayer(head.own, second, files, { site: own, first: first.raw.toString('base64') },
		new Map(Object.entries(shared.files).map(([path, f]) => [f.type + f.sha, path])));
}

for (const name of readdirSync(data)) if (!keep.has(name)) rmSync(join(data, name));
writeFileSync(headPath, JSON.stringify(head, null, '\t') + '\n');
