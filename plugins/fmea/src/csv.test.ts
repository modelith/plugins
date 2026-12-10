import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { csvCell, csvText, utf8Base64WithBom } from "./csv.ts";

describe("csv", () => {
  test("quotes only cells with a comma, a quote or a line break", () => {
    assert.equal(csvCell("湯が沸かない"), "湯が沸かない");
    assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
    assert.equal(csvCell("a\nb"), '"a\nb"');
  });

  test("ends every line with CRLF", () => {
    assert.equal(csvText([["a", "b"], ["1", "x,y"]]), 'a,b\r\n1,"x,y"\r\n');
    assert.equal(csvText([]), "");
  });

  test("encodes UTF-8 with a byte order mark", () => {
    assert.equal(Buffer.from(utf8Base64WithBom("重大度"), "base64").toString("utf8"), "﻿重大度");
  });
});
