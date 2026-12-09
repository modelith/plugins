import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { describe, test } from "node:test";
import { folderOfTag, pluginFiles, registryEntry, releaseTag, tagMismatch, zip } from "./lib.mjs";

describe("pluginFiles", () => {
  test("a rules plugin packs the manifest and its rule files", () => {
    // Arrange
    const manifest = { contributes: { rules: ["rules.yaml", "more/naming.yaml"] } };
    // Act
    const files = pluginFiles(manifest);
    // Assert
    assert.deepEqual(files, ["modelith-plugin.json", "rules.yaml", "more/naming.yaml"]);
  });

  test("a browser plugin packs the manifest and main", () => {
    assert.deepEqual(pluginFiles({ main: "main.js" }), ["modelith-plugin.json", "main.js"]);
  });

  test("a file listed twice is packed once", () => {
    assert.deepEqual(pluginFiles({ contributes: { rules: ["a.yaml", "a.yaml"] } }), ["modelith-plugin.json", "a.yaml"]);
  });

  for (const path of ["../secret.yaml", "/etc/passwd", "a/../../b.yaml", "a\\b.yaml", ""]) {
    test(`a path outside the folder is refused: ${JSON.stringify(path)}`, () => {
      assert.throws(() => pluginFiles({ contributes: { rules: [path] } }), /not a path inside the plugin folder/);
    });
  }
});

describe("releaseTag", () => {
  test("is the folder, -v and the version", () => {
    assert.equal(releaseTag("requirements", "0.1.0"), "requirements-v0.1.0");
  });
});

describe("tagMismatch", () => {
  test("the expected tag matches", () => {
    assert.equal(tagMismatch("requirements-v0.1.0", "requirements-v0.1.0"), undefined);
  });

  for (const tag of ["v0.1.0", "requirements-v0.1.1", "naming-v0.1.0", "requirements-0.1.0"]) {
    test(`a different tag is refused: ${tag}`, () => {
      assert.match(tagMismatch(tag, "requirements-v0.1.0") ?? "", /expected "requirements-v0\.1\.0"/);
    });
  }
});

describe("folderOfTag", () => {
  for (const [tag, folder] of [
    ["requirements-v0.1.0", "requirements"],
    ["naming-rules-v1.2.3", "naming-rules"],
    ["naming-v1.0.0-beta.1", "naming"],
    ["a-v2-v1.0.0", "a-v2"],
  ]) {
    test(`${tag} → ${folder}`, () => {
      assert.equal(folderOfTag(tag), folder);
    });
  }

  for (const tag of ["v0.1.0", "requirements", "requirements-v1.0", "Requirements-v0.1.0", "../x-v0.1.0", "-v0.1.0"]) {
    test(`not a plugin release tag: ${JSON.stringify(tag)}`, () => {
      assert.equal(folderOfTag(tag), undefined);
    });
  }
});

describe("zip", () => {
  const entries = [
    { name: "modelith-plugin.json", data: Buffer.from('{"id":"com.example.x"}') },
    { name: "rules/ルール.yaml", data: Buffer.from("rules: []\n") },
  ];

  test("the same files give the same bytes", () => {
    assert.deepEqual(zip(entries), zip(entries));
  });

  test("every file can be read back from its local header", () => {
    // Arrange
    const archive = zip(entries);
    // Act
    const read = readLocalEntries(archive);
    // Assert
    assert.deepEqual(read, entries.map(({ name, data }) => ({ name, text: data.toString("utf8") })));
  });

  test("the end record counts the files and points at the central directory", () => {
    const archive = zip(entries);
    const end = archive.subarray(archive.length - 22);
    assert.equal(end.readUInt32LE(0), 0x06054b50);
    assert.equal(end.readUInt16LE(10), 2);
    assert.equal(archive.readUInt32LE(end.readUInt32LE(16)), 0x02014b50);
  });

  test("an empty archive is just the end record", () => {
    assert.equal(zip([]).length, 22);
  });
});

describe("registryEntry", () => {
  const manifest = { id: "com.example.trace", name: "Trace", version: "0.2.0", apiVersion: "0", runtime: "rules", license: "MIT" };

  test("describes the release of the repository that built it", () => {
    // Act
    const entry = registryEntry({ manifest, repository: "example-inc/modelith-trace", tag: "trace-v0.2.0", sha256: "a".repeat(64) });
    // Assert
    assert.deepEqual(entry, {
      id: "com.example.trace",
      name: "Trace",
      publisher: { name: "example-inc", github: "example-inc" },
      repository: "https://github.com/example-inc/modelith-trace",
      apiVersion: "0",
      runtime: "rules",
      license: "MIT",
      pricing: "free",
      versions: [
        {
          version: "0.2.0",
          url: "https://github.com/example-inc/modelith-trace/releases/download/trace-v0.2.0/plugin.zip",
          sha256: "a".repeat(64),
        },
      ],
    });
  });

  test("uses the manifest's author as the publisher name", () => {
    const entry = registryEntry({ manifest: { ...manifest, author: "Example Inc." }, repository: "example-inc/x", tag: "v0.2.0", sha256: "" });
    assert.deepEqual(entry.publisher, { name: "Example Inc.", github: "example-inc" });
  });
});

/** Reads the files of a zip by walking its local headers (enough for archives made by `zip`). */
function readLocalEntries(archive) {
  const files = [];
  let at = 0;
  while (archive.readUInt32LE(at) === 0x04034b50) {
    const compressedSize = archive.readUInt32LE(at + 18);
    const nameLength = archive.readUInt16LE(at + 26);
    const name = archive.subarray(at + 30, at + 30 + nameLength).toString("utf8");
    const start = at + 30 + nameLength;
    files.push({ name, text: inflateRawSync(archive.subarray(start, start + compressedSize)).toString("utf8") });
    at = start + compressedSize;
  }
  return files;
}
