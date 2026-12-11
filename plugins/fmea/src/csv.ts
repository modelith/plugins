// Turns rows into CSV text and into the base64 that `exported` expects. No decisions about FMEA here.

/**
 * Makes CSV text from rows (RFC 4180). Lines end with CRLF.
 *
 * @param rows - the header row first, then one row per line
 * @returns the CSV text
 * @example
 * csvText([["a", "b"], ["1", "x,y"]]) // → 'a,b\r\n1,"x,y"\r\n'
 */
export function csvText(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => `${row.map(csvCell).join(",")}\r\n`).join("");
}

/**
 * Quotes a CSV cell when it holds a comma, a quote or a line break.
 *
 * @example
 * csvCell("Pump")     // → "Pump"
 * csvCell('a "b", c') // → '"a ""b"", c"'
 */
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Encodes text as UTF-8 with a byte order mark, in base64.
 * The mark lets spreadsheet apps such as Excel read Japanese text correctly.
 *
 * @example
 * utf8Base64WithBom("a") // → "77u/YQ=="
 */
export function utf8Base64WithBom(text: string): string {
  const bytes = new TextEncoder().encode(`﻿${text}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
