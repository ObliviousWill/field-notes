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
	async function resume() {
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

	async function read(path) {
		if (!manifest) await resume();
		const entry = manifest && manifest.files[path];
		if (!entry) throw new Error(`No such file: ${path}`);
		const bytes = new Uint8Array(await (await get(`data/${entry.id}.bin`)).arrayBuffer());
		return { bytes: await open(key, entry.id, bytes), type: entry.type };
	}

	async function url(path) {
		const { bytes, type } = await read(path);
		return URL.createObjectURL(new Blob([bytes], { type }));
	}

	window.Vault = { dir, unlock, resume, lock, read, url, WrongPassword };
})();
