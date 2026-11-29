// Decisions for packaging one plugin of this repository: which files go into plugin.zip, how the zip is laid out,
// and what the plugin-registry entry looks like. No file or network access here; see package.mjs.

import { crc32, deflateRawSync } from "node:zlib";

export const MANIFEST_FILE = "modelith-plugin.json";

/**
 * Lists the files of a plugin folder that belong in its package: the manifest, the rule files and `main`.
 *
 * @param {{ main?: string, contributes?: { rules?: string[] } }} manifest - the parsed `modelith-plugin.json`
 * @returns {string[]} paths relative to the plugin folder, without duplicates
 * @throws {Error} when a path leaves the plugin folder (absolute, `..`, or a backslash)
 * @example
 * pluginFiles({ contributes: { rules: ["rules.yaml"] } }) // → ["modelith-plugin.json", "rules.yaml"]
 * pluginFiles({ main: "main.js" })                        // → ["modelith-plugin.json", "main.js"]
 */
export function pluginFiles(manifest) {
  const files = [MANIFEST_FILE, ...(manifest.contributes?.rules ?? []), ...(manifest.main === undefined ? [] : [manifest.main])];
  for (const file of files) {
    if (file.startsWith("/") || file.includes("\\") || file.split("/").includes("..") || file === "") {
      throw new Error(`"${file}" is not a path inside the plugin folder`);
    }
  }
  return [...new Set(files)];
}

/**
 * Names the release tag of one plugin in this repository: the plugin's folder, then `-v` and its version.
 * One repository holds several plugins, so the tag says which plugin a release is for.
 *
 * @param {string} folder - the plugin's folder name under `plugins/`, such as `requirements`
 * @param {string} version - `version` from the manifest
 * @returns {string} the tag, such as `requirements-v0.1.0`
 * @example
 * releaseTag("requirements", "0.1.0") // → "requirements-v0.1.0"
 */
export function releaseTag(folder, version) {
  return `${folder}-v${version}`;
}

/**
 * Checks that the tag being released is the plugin's release tag.
 *
 * @param {string} tag - the Git tag being released
 * @param {string} expected - the tag from `releaseTag`
 * @returns {string | undefined} why they do not match, or undefined when they do
 * @example
 * tagMismatch("requirements-v0.1.0", "requirements-v0.1.0") // → undefined
 * tagMismatch("requirements-v0.2.0", "requirements-v0.1.0") // → 'The tag "requirements-v0.2.0" does not match … (expected "requirements-v0.1.0")'
 */
export function tagMismatch(tag, expected) {
  return tag === expected ? undefined : `The tag "${tag}" does not match the plugin folder and manifest version (expected "${expected}")`;
}

/**
 * Finds the plugin folder that a release tag is for.
 *
 * @param {string} tag - a tag such as `requirements-v0.1.0`
 * @returns {string | undefined} the folder name, or undefined when the tag is not `<folder>-v<version>`
 * @example
 * folderOfTag("requirements-v0.1.0")    // → "requirements"
 * folderOfTag("naming-v1.0.0-beta.1")   // → "naming"
 * folderOfTag("v0.1.0")                 // → undefined
 */
export function folderOfTag(tag) {
  return /^([a-z0-9][a-z0-9-]*?)-v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]*)?$/.exec(tag)?.[1];
}

/**
 * Builds a zip archive. The same input always gives the same bytes (fixed timestamps, given order),
 * so the SHA-256 in the registry can be reproduced from the source.
 *
 * @param {{ name: string, data: Uint8Array }[]} entries - files to store, with `/`-separated names
 * @returns {Buffer} the zip file
 * @example
 * zip([{ name: "a.txt", data: Buffer.from("hi") }]) // → <Buffer 50 4b 03 04 …>
 */
export function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, "utf8");
    const compressed = deflateRawSync(data);
    const fields = { crc: crc32(data), compressedSize: compressed.length, size: data.length, nameLength: nameBytes.length };
    const local = Buffer.concat([localHeader(fields), nameBytes, compressed]);
    centrals.push(Buffer.concat([centralHeader(fields, offset), nameBytes]));
    locals.push(local);
    offset += local.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

const UTF8_NAMES = 0x0800;
const DEFLATE = 8;
const DOS_DATE_1980_01_01 = (1 << 5) | 1;

/** Writes a local file header (without the name). */
function localHeader({ crc, compressedSize, size, nameLength }) {
  const b = Buffer.alloc(30);
  b.writeUInt32LE(0x04034b50, 0);
  b.writeUInt16LE(20, 4);
  b.writeUInt16LE(UTF8_NAMES, 6);
  b.writeUInt16LE(DEFLATE, 8);
  b.writeUInt16LE(0, 10);
  b.writeUInt16LE(DOS_DATE_1980_01_01, 12);
  b.writeUInt32LE(crc, 14);
  b.writeUInt32LE(compressedSize, 18);
  b.writeUInt32LE(size, 22);
  b.writeUInt16LE(nameLength, 26);
  return b;
}

/** Writes a central directory header (without the name). */
function centralHeader({ crc, compressedSize, size, nameLength }, offset) {
  const b = Buffer.alloc(46);
  b.writeUInt32LE(0x02014b50, 0);
  b.writeUInt16LE(20, 4);
  b.writeUInt16LE(20, 6);
  b.writeUInt16LE(UTF8_NAMES, 8);
  b.writeUInt16LE(DEFLATE, 10);
  b.writeUInt16LE(0, 12);
  b.writeUInt16LE(DOS_DATE_1980_01_01, 14);
  b.writeUInt32LE(crc, 16);
  b.writeUInt32LE(compressedSize, 20);
  b.writeUInt32LE(size, 24);
  b.writeUInt16LE(nameLength, 28);
  b.writeUInt32LE(offset, 42);
  return b;
}

/**
 * Builds the plugin-registry entry (`plugins/<id>.json`) for one released version.
 * The first release adds the whole file; later releases add the `versions` item to the existing file.
 *
 * @param {object} args
 * @param {{ id: string, name: string, version: string, apiVersion: string, runtime: string, license: string, author?: string }} args.manifest
 * @param {string} args.repository - `owner/name` of the GitHub repository that publishes the release
 * @param {string} args.tag - the release tag, such as `requirements-v0.1.0`
 * @param {string} args.sha256 - SHA-256 of plugin.zip in lowercase hex
 * @returns {object} an entry in the shape of plugin-sdk's `registry-entry.schema.json`
 * @example
 * registryEntry({ manifest: { id: "org.modelith-studio.x", name: "X", version: "0.1.0", apiVersion: "0", runtime: "rules", license: "MIT" },
 *                 repository: "modelith/plugins", tag: "x-v0.1.0", sha256: "ab…" })
 * // → { id: "org.modelith-studio.x", …, publisher: { name: "modelith", github: "modelith" },
 * //     versions: [{ version: "0.1.0", url: "https://github.com/modelith/plugins/releases/download/x-v0.1.0/plugin.zip", sha256: "ab…" }] }
 */
export function registryEntry({ manifest, repository, tag, sha256 }) {
  const [owner] = repository.split("/");
  return {
    id: manifest.id,
    name: manifest.name,
    publisher: { name: manifest.author ?? owner, github: owner },
    repository: `https://github.com/${repository}`,
    apiVersion: manifest.apiVersion,
    runtime: manifest.runtime,
    license: manifest.license,
    pricing: "free",
    versions: [
      {
        version: manifest.version,
        url: `https://github.com/${repository}/releases/download/${encodeURIComponent(tag)}/plugin.zip`,
        sha256,
      },
    ],
  };
}
