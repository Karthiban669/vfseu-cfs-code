// Legacy readJsonBody(): json_decode(php://input, true) ?: [] (appendix §0 step 8).
// Read regardless of Content-Type; invalid JSON, invalid UTF-8, a BOM or a non-array
// value all become an empty body. Size limit is body-parser's default (no legacy evidence).
import express, { type RequestHandler } from "express";
import { isPhpArray } from "../services/phpCompat.js";

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function decodeBody(body: unknown): unknown {
  if (!Buffer.isBuffer(body) || body.length === 0) return {};
  try {
    const value: unknown = JSON.parse(utf8.decode(body));
    return isPhpArray(value) ? value : {};
  } catch {
    return {};
  }
}

const parseJson: RequestHandler = (req, _res, next) => {
  req.body = decodeBody(req.body);
  next();
};

export const readJsonBody: RequestHandler[] = [express.raw({ type: () => true, inflate: false }), parseJson];
