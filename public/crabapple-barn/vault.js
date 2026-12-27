/* Opens the encrypted files in this folder. Everything here is safe to publish:
   the password is never stored, and without it the files in data/ are noise.
   Files are AES-256-GCM. The key is wrapped with PBKDF2-SHA-256 of the password. */
(function () {
	'use strict';
	const dir = new URL('.', document.currentScript.src).href;
	const STORE = 'fn:crabapple-barn';
	const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
	const text = new TextEncoder();
	let key = null;
	let manifest = null;

	class WrongPassword extends Error {}

	// Capitals, spaces and hyphens don't matter, so phone keyboards can't trip anyone up
	const tidy = (s) =>
		s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

	async function get(path, options) {
		const res = await fetch(dir + path, options);
		if (!res.ok) throw new Error(`Could not fetch ${path} (${res.status})`);
		return res;
	}

	// Each file is a 12-byte nonce, then the ciphertext. The file's name is authenticated too.
	const open = (k, name, bytes) =>
		crypto.subtle.decrypt(
			{ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: text.encode(name) },
			k,
			bytes.subarray(12),
		);

	const importKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);

	async function readManifest(k, head) {
		const bytes = new Uint8Array(await (await get(`data/${head.manifest}.bin`)).arrayBuffer());
		return JSON.parse(new TextDecoder().decode(await open(k, head.manifest, bytes)));
	}

	const header = async () => (await get('vault.json', { cache: 'no-cache' })).json();

	async function unlock(password) {
		const head = await header();
		const base = await crypto.subtle.importKey('raw', text.encode(tidy(password)), 'PBKDF2', false, ['deriveKey']);
		const wrapper = await crypto.subtle.deriveKey(
			{ name: 'PBKDF2', hash: 'SHA-256', salt: b64(head.salt), iterations: head.iterations },
			base,
			{ name: 'AES-GCM', length: 256 },
			false,
			['decrypt'],
		);
		let raw;
		try {
			raw = new Uint8Array(await open(wrapper, 'key', b64(head.key)));
		} catch {
			throw new WrongPassword();
		}
		key = await importKey(raw);
		manifest = await readManifest(key, head);
		try {
			// This tab only: closing it locks the area again
			sessionStorage.setItem(STORE, btoa(String.fromCharCode(...raw)));
		} catch {}
		return manifest;
	}

	// Reopen without asking again, if this tab has already been unlocked
	let resuming = null;
	const resume = () => (resuming ??= reopen().finally(() => (resuming = null)));
	async function reopen() {
		let saved = null;
		try {
			saved = sessionStorage.getItem(STORE);
		} catch {}
		if (!saved) return null;
		const head = await header();
		try {
			key = await importKey(b64(saved));
			manifest = await readManifest(key, head);
			return manifest;
		} catch (error) {
			if (error.name === 'OperationError') {
				lock();
				return null;
			}
			throw error;
		}
	}

	function lock() {
		key = manifest = null;
		try {
			sessionStorage.removeItem(STORE);
		} catch {}
	}

	// Encrypted files are kept on the device, still encrypted, so a second visit skips the
	// download. Every changed file gets a new name, so a kept copy is never out of date.
	const shelf = 'caches' in window ? caches.open('crabapple-barn').catch(() => null) : Promise.resolve(null);
	const coming = new Map();
	function bin(id) {
		if (!coming.has(id)) {
			const job = (async () => {
				const name = `${dir}data/${id}.bin`;
				const kept = await shelf;
				const hit = kept && (await kept.match(name).catch(() => null));
				if (hit) return hit.arrayBuffer();
				const bytes = await (await get(`data/${id}.bin`)).arrayBuffer();
				if (kept) kept.put(name, new Response(bytes)).catch(() => {});
				return bytes;
			})();
			coming.set(id, job);
			job.catch(() => coming.delete(id));
		}
		return coming.get(id);
	}

	// Same test as the model's own. It shrinks textures on phones, so send phones the small ones.
	const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820;
	const pick = (path) =>
		(phone && manifest.files[`${path}@phone`]) ||
		('DecompressionStream' in window && manifest.files[`${path}@gz`]) ||
		manifest.files[path];

	async function read(path) {
		if (!manifest) await resume();
		const entry = manifest && pick(path);
		if (!entry) throw new Error(`No such file: ${path}`);
		const sealed = new Uint8Array(await bin(entry.id));
		coming.delete(entry.id);
		let bytes = await open(key, entry.id, sealed);
		if (entry === manifest.files[`${path}@gz`])
			bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
		return { bytes, type: entry.type };
	}

	// Fetch the model's files ahead of time: its page first, then the version it opens with
	async function warm() {
		if (!manifest) await resume();
		if (!manifest) return;
		const late = (path) => (path.endsWith('.html') ? 0 : /vol-(?!full)/.test(path) ? 2 : 1);
		const queue = Object.keys(manifest.files)
			.filter((path) => path.startsWith('model/') && !path.includes('@'))
			.sort((a, b) => late(a) - late(b))
			.map((path) => pick(path).id);
		await Promise.all(Array.from({ length: 10 }, async () => {
			while (queue.length) await bin(queue.shift()).catch(() => {});
		}));
		const kept = await shelf;
		if (!kept) return;
		const current = new Set(Object.values(manifest.files).map((f) => `${dir}data/${f.id}.bin`));
		for (const { url } of await kept.keys()) if (!current.has(url)) await kept.delete(url);
	}

	async function url(path) {
		const { bytes, type } = await read(path);
		return URL.createObjectURL(new Blob([bytes], { type }));
	}

	window.Vault = { dir, unlock, resume, lock, read, url, warm, WrongPassword };
})();
