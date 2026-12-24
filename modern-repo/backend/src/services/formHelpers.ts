// FORM-01/02 helpers ported from api/commonFns.php (FORM appendix §2a-§2d).
import { randomBytes, randomInt } from "node:crypto";
import { dbSelect } from "../config/db.js";
import { asciiLower, phpHtmlSpecialChars, phpIntval, phpNl2br, phpToString, phpTrim } from "./phpCompat.js";

const XSS_SEARCHES = ["<", ">", "&lt;", "&gt;", "&#x3C;", "&#x3E;", "'", "&apos;", "&#x27;", "(", ")"];

/** XSSFilter(): sequential case-sensitive str_replace with '' (§2a). */
export function xssFilter(s: string): string {
  let out = s;
  for (const search of XSS_SEARCHES) out = out.replaceAll(search, "");
  return out;
}

/** resolveLanguageId() (§2b). */
export async function resolveLanguageId(idIn: unknown, codeIn: unknown): Promise<number | null> {
  const id = phpTrim(phpToString(idIn));
  const code = asciiLower(phpTrim(phpToString(codeIn)));
  if (id !== "") {
    const rows = await dbSelect("SELECT language_id FROM language_master WHERE language_id = :language_id LIMIT 1", {
      language_id: id,
    });
    if (rows[0]) return phpIntval(rows[0].language_id);
  }
  if (code !== "") {
    const rows = await dbSelect("SELECT language_id FROM language_master WHERE language_code = :language_code LIMIT 1", {
      language_code: code,
    });
    if (rows[0]) return phpIntval(rows[0].language_id);
  }
  return null;
}

const TICKET_CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** generateMiootTicketId() (§2c): up to 25 checked attempts, then unchecked hex fallback. */
export async function generateMiootTicketId(): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt++) {
    let id = "CFS-";
    for (let i = 0; i < 5; i++) id += TICKET_CHARSET.charAt(randomInt(0, 36));
    const rows = await dbSelect("SELECT 1 FROM request_master WHERE mioot_ticket_id = :ticket LIMIT 1", { ticket: id });
    if (rows.length === 0) return id;
  }
  return `CFS-${randomBytes(4).toString("hex").slice(0, 5).toUpperCase()}`;
}

const BORDER = "#c5d0dc";
const LABEL_STYLE = `border:1px solid ${BORDER};padding:8px 12px;font-size:14px;line-height:20px;font-weight:bold;width:200px;vertical-align:top;text-align:left;background:#f4f7fb;color:#1e3a5f;border-left:4px solid #e86020;`;
const VALUE_STYLE = `border:1px solid ${BORDER};padding:8px 12px;font-size:14px;line-height:20px;font-weight:normal;vertical-align:top;text-align:left;background:#ffffff;color:#222;`;
const QUERY_LABEL_STYLE = `border:1px solid ${BORDER};padding:8px 12px;font-size:14px;line-height:20px;font-weight:bold;text-align:left;background:#f4f7fb;color:#1e3a5f;border-left:4px solid #e86020;`;
const QUERY_VALUE_STYLE = `border:1px solid ${BORDER};padding:10px 12px;font-size:14px;line-height:22px;font-weight:normal;text-align:left;background:#ffffff;color:#222;white-space:pre-wrap;`;
const TABLE_OPEN = `<table width="100%" cellpadding="8" cellspacing="0" border="1" style="border-collapse:collapse;border:1px solid ${BORDER};width:100%;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#222;background:#fff;">`;

const H = (v: unknown): string => phpHtmlSpecialChars(phpToString(v));

/** cfs_query_message_table() (§2d): ticket HTML, no whitespace between tags. */
export function queryMessageTable(rows: Array<[string, unknown]>, queryText = ""): string {
  let html = TABLE_OPEN;
  for (const [label, value] of rows) {
    if (asciiLower(label) === "query") continue;
    html += `<tr><td width="200" style="${LABEL_STYLE}">${H(label)}</td><td style="${VALUE_STYLE}">${phpNl2br(H(value))}</td></tr>`;
  }
  if (queryText !== "") {
    html += `<tr><td colspan="2" style="${QUERY_LABEL_STYLE}">Query</td></tr><tr><td colspan="2" style="${QUERY_VALUE_STYLE}">${phpNl2br(H(queryText))}</td></tr>`;
  }
  return `${html}</table>`;
}
