> **Status of this appendix (main session, 2026-12-24).** Extracted by the `legacy-discovery` agent from the 2026-12-23 snapshot for the FND implementation batch; static reading only. It refines [FND-foundation.md](FND-foundation.md) and is the implementer's source of exact behaviour. How its gaps are settled:
>
> - GAP-FND-1 → DEC-021: PHP 8.1+, so numeric columns are JSON numbers; DECIMAL and DATETIME values stay strings. Target: mysql2 with `dateStrings: true`, default typed numbers.
> - GAP-FND-2, GAP-FND-3 → keep the SQL text, WHERE clauses and (absence of) ORDER BY verbatim so collation and row order stay the database's.
> - GAP-FND-4 → open under GAP-005 (schema). Do not truncate or pad values in code.
> - GAP-FND-5 → reproduce the client code path as written (registered or not); runtime confirmation later.
> - GAP-FND-6 → Express equivalents: uncaught errors use the generic error handler (CHG-001/CHG-021 spirit); Host from `req.hostname`; HTTPS from `req.secure` (trust proxy per CHG-009).
> - GAP-FND-7 → use the standard private (10/8, 172.16/12, 192.168/16, fc00::/7) and reserved (0/8, 127/8, 169.254/16, 240/4, ::1, ::/128, ::ffff:0:0/96, fe80::/10) ranges, as in PHP's FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE.
> - GAP-FND-8 → CHG-022 (Liberation Serif Bold; font file pending, GAP-026), DEC-022 (@napi-rs/canvas). Parity criterion: same size, layout, colours, noise counts and legibility; JPEG bytes are not compared.
> - GAP-FND-9 → covered by approved CHG-003 (CSPRNG).
> - GAP-FND-10 → CHG-023 (Node encoding behaviour accepted).
> - Also applicable: CHG-002 with DEC-020 (single-block AES-256 key wrap, 32-hex), CHG-004, CHG-006, CHG-007 with DEC-018 (in-memory missions per session), CHG-009, CHG-032 (security headers on /health and a JSON 404), CHG-035 (per-IP limit on getSession, 30 per minute). CHG-005 (rejected 2026-12-23) is superseded by CHG-035.


# FND implementation appendix: exact legacy behaviour (static source reading only)

Revision for every citation: unversioned snapshot of 2026-12-23 (CFS set hash `1557b043…4245`). Server paths are relative to `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\`. Client refs are `assets/index-Cvg7Zbx3.js` line L11/L27/L29 plus the minified identifier.

Nothing was executed and the DB was not accessed. Runtime behaviour is not verified.

Evidence classes used below:
- **[SRC]**: source fact.
- **[DEC]**: decision supplied by the orchestrator (DEC-005: the local DBQuery is live; DEC-008: UTC).
- **[PHP]**: language/runtime semantics I am relying on, not observed.
- **[GAP-FND-n]**: cannot be determined.

`conParams.php` was not opened. The only hard-coded IP is shown as `<redacted IP>`.

---

## 0. Common request pipeline (every FND endpoint)

Order, per `<ep>/index.php:2` → `conn.php`:
1. `cors.php`, see §1 (conn.php:2).
2. `conParams.php` defines `$__host, $__dbname, $__username, $__password` (conn.php:3). Per the user, it defines nothing else (Q32).
3. DB connection (conn.php:5-16). [DEC-005] The live branch is the `else` branch:
   - `new PDO("mysql:host=…;dbname=…;charset=utf8mb4", user, pass, [ERRMODE_EXCEPTION, DEFAULT_FETCH_MODE=FETCH_ASSOC])`.
   - `ATTR_EMULATE_PREPARES` is not set, so the pdo_mysql default (emulation ON) applies [PHP].
   - A connect failure throws outside any try. It becomes an uncaught PDOException → PHP fatal. With display_errors=0 this is expected to give HTTP 500 with an empty body [PHP; GAP-FND-6].
4. Local `DBQuery` (conn.php:18-49):
   - `query($sql, $params=[])`: `prepare($sql)`. Each param key gets a `:` prefix if it lacks one. `execute($bound)`: every value is bound as PDO::PARAM_STR (string-quoted under emulation; PHP `null` becomes SQL NULL) [PHP].
   - If `preg_match('/^\s*(SELECT|SHOW|DESCRIBE|EXPLAIN)/i', $sql)`, it returns `fetchAll(FETCH_ASSOC)` (a list of assoc rows, `[]` when empty). Otherwise it returns `true`.
   - Exceptions are not caught; they propagate.
5. `header('Content-Type: application/json')` (conn.php:52). `include_once commonFns.php` (conn.php:54).
6. `$currentEndpoint = basename(dirname($_SERVER['SCRIPT_NAME'] ?? 'request'))` (conn.php:56). This is the folder name exactly: `getSession`, `getCaptcha`, `IamLive`, `getLanguageStrings`, `GetCountry`, `GetCity`, `getReason`. Quirk: if SCRIPT_NAME is missing, `dirname('request')` = `.` and `basename` gives `.`.
7. `enforceAllowedHost($db, $currentEndpoint)` (conn.php:57), see §2. It runs **before** the body is read and outside the endpoint try/catch, so a DB error here is uncaught → 500 [PHP; GAP-FND-6].
8. Endpoint: `$post = readJsonBody()` = `json_decode(file_get_contents('php://input'), true) ?: []` (commonFns.php:312-315).
   - Falsy decodes (`null`, `0`, `false`, `""`, `[]`, invalid JSON) become `[]`.
   - A truthy scalar is returned as-is. All later reads use `$post['x'] ?? default`, which returns the default for scalars [PHP isset semantics], so non-object bodies behave like empty ones.
9. No endpoint checks the HTTP method [SRC]. An OPTIONS request **without** an Origin header falls through and runs the endpoint with an empty body.

Exception catch types:
- getSession catches `Throwable` (getSession:75).
- All other FND endpoints catch `Exception` only (getCaptcha:122, IamLive:14, GetCity:39, getReason:41, getLanguageStrings:174, GetCountry:148).
- A PHP `Error`/`TypeError` (e.g. `trim(array)` under PHP 8) escapes → 500 [PHP; GAP-FND-1].

---

## 1. cors.php (exact order)

1. `error_reporting(E_ALL)`, `display_errors=0`, `log_errors=1` (:2-4).
2. If `php_sapi_name() === 'cli'`, the whole rest of the file is skipped: no checks, no headers (:6).
3. If `isset($_SERVER['CONTENT_LENGTH']) && isset($_SERVER['HTTP_TRANSFER_ENCODING'])`:
   - Respond 400, `Content-Type: text/plain`, body `Bad Request` (exact, no newline), then exit (:7-14).
   - `isset` is true even for an empty-string value. Whether the SAPI/proxy supplies these is GAP-FND-6.
4. `$origin = $_SERVER['HTTP_ORIGIN'] ?? null` (:21).
   - Origin absent: steps 5-6 are skipped entirely. No CORS headers, no 415 check.
5. **Allowed** origin: `in_array($origin, ['https://uat.mioot.com','https://vfseu.mioot.com'], true)`. This is a strict, case-sensitive, whole-string match, so a trailing slash, a port or uppercase all fail.
   - Headers (:25-29), in order:
     - `Access-Control-Allow-Origin: <origin>`
     - `Access-Control-Allow-Methods: GET, POST, OPTIONS`
     - `Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With`
     - `Access-Control-Allow-Credentials: true`
     - `Vary: Origin`
   - If `REQUEST_METHOD === 'OPTIONS'` (case-sensitive): 204, empty body, exit (:31-34). No security headers are sent.
   - If the method is in `['POST','PUT','PATCH']` (loose `in_array`): read `$ct = $_SERVER['CONTENT_TYPE'] ?? ''`. If `$ct !== '' && stripos($ct,'application/json') !== 0`, respond 415 (:36-43):
     - Header `Content-Type: application/json`.
     - Body, byte-exact (json_encode escapes `/`): `{"error":"Unsupported Media Type. Expected application\/json"}`
     - "Non-empty" means any string other than `''`. A whitespace-only value counts as non-empty. The check is a case-insensitive prefix test, so `application/json; charset=utf-8` and `application/jsonx` pass, while ` application/json` (leading space) and `text/plain` fail.
6. **Disallowed** origin (:44-57):
   - Headers: `Access-Control-Allow-Origin: <origin>` (echoed raw), Allow-Methods, Allow-Headers (same values as above), `Vary: Origin`. No Allow-Credentials.
   - Then 403, `Content-Type: application/json`, body: `{"status":0,"access_denied":1,"message":"Access denied.","error":"Forbidden - Origin not allowed"}`. Exit. No security headers.
7. Security headers on every non-CLI request that got this far (:60-64):
   - `Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self';` (note the trailing `;`)
   - `X-Frame-Options: DENY`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Permissions-Policy: interest-cohort=(), camera=(), microphone=(), geolocation=()`
8. HSTS `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` is sent only if `!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'` (:66-68).
   - `empty('0')` is true, so `"0"` means no HSTS.
   - The comparison is case-sensitive, so `"OFF"` still gets HSTS.

Header names: PHP exposes them as `HTTP_ORIGIN`, `HTTP_TRANSFER_ENCODING` and `CONTENT_TYPE`, so name case is irrelevant [PHP]. Values are compared as described above.

---

## 2. Host allow-list: getRequestHost / normalizeAllowedHost / isAllowedHost / enforceAllowedHost (commonFns.php:388-464)

`getRequestHost()` (:388-414):
- Candidates, in order: `HTTP_ORIGIN ?? ''`, then `HTTP_REFERER ?? ''`.
- For each candidate:
  - `v = trim(v)` with PHP's default trim set ` \t\n\r\0\x0B`. If `v === ''`, go to the next candidate.
  - If `v` starts with `http://` or `https://` (case-insensitive), `host = strtolower((string) parse_url(v, PHP_URL_HOST))`. parse_url drops port, userinfo, path and query. A failure or missing host gives `''`. No IDN conversion; brackets are kept for IPv6. strtolower is ASCII.
  - Otherwise `host = strtolower(explode(':', v)[0])`. For example, Origin `null` gives host `"null"`.
  - If `host !== ''`, return it. Otherwise try the next candidate. Referer is therefore used only when Origin is absent, empty, or has an unparseable host.
- If no candidate yields a host, return `''`.
- No `www.` stripping and no trailing-dot removal.

`normalizeAllowedHost(value)` (:416-423), applied to each DB value:
1. `strtolower(trim((string) value))`
2. `preg_replace('#^https?://#i', '', …)`
3. `explode('/', …)[0]`
4. `explode(':', …)[0]`

No www stripping and no userinfo handling.

`isAllowedHost($db)` (:425-450):
- `host = getRequestHost()`. If `''`, return false. No DB query is made in that case.
- Query: `SELECT allowed_host FROM allowed_networks WHERE status = 1`. No params, no ORDER BY.
- If the result is empty, return false.
- Return true at the first row where `allowed !== '' && host === allowed` (exact string equality after normalisation).
- Otherwise return false.

`enforceAllowedHost($db, $endpoint)` (:452-464), when the host is not allowed:
- `writeErrorLog($db, null, $endpoint, 'host', 'Request host is not allowed.')`.
- Then `jsonExit(['status'=>0,'access_denied'=>1,'message'=>'Access denied.'], 403)`.
- This is always plaintext, because no session is set yet. Body: `{"status":0,"access_denied":1,"message":"Access denied."}`.
- It applies to all 7 endpoints, getSession included.

---

## 3. Client IP helpers and the is_from guard

`getRealIpAddr()` (commonFns.php:44-53). Used **only** for stored `ip_address` values (error_log, form_sessions).
- If `!empty(HTTP_CLIENT_IP)`, return it raw.
- Else if `!empty(HTTP_X_FORWARDED_FOR)`, return it raw. This is the full comma list, untrimmed and unvalidated.
- Else return `REMOTE_ADDR ?? ''`.
- `empty('0')` is true, so a header value of `"0"` is skipped.

`cfs_client_ip()` (:63-79). Used for the is_from check only.
- `remote = trim((string)(REMOTE_ADDR ?? ''))`.
- `isPublic(ip)` = `filter_var(ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false`. It accepts IPv4 and IPv6. Invalid strings are not public.
  - Private ranges (PHP docs): 10/8, 172.16/12, 192.168/16, IPv6 FC00::/7.
  - Reserved ranges: 0/8, 127/8, 169.254/16, 240/4, IPv6 ::1, ::, ::ffff:0:0/96, FE80::/10.
  - 100.64/10 (CGNAT) is not excluded in the classic lists. The exact lists are PHP-version dependent [PHP; GAP-FND-7].
- If `remote === ''` or `isPublic(remote)`, return `remote`.
- Else: `list = array_reverse(array_map('trim', explode(',', (string)(HTTP_X_FORWARDED_FOR ?? ''))))`. Return the first public entry, i.e. the **right-most** public one.
- If none is public, return `remote`.

`cfs_guard_is_from($db, $payload, $session, $endpoint)` (:85-107):
1. If `intval($payload['is_from'] ?? 0) !== 1`, return. [PHP intval: `1`, `"1"`, `"1abc"`, `1.9`, `true` and a non-empty array all give 1; `"mioot"` gives 0.]
2. `serverHost = strtolower(explode(':', (string)(HTTP_HOST ?? SERVER_NAME ?? ''))[0])`. This is the server's Host header, not Origin.
3. If `strpos(serverHost, 'uat.') !== false` (a substring anywhere) or serverHost ∈ `{'localhost','127.0.0.1'}` (strict), return (bypass).
4. `ip = cfs_client_ip()`. If `in_array(ip, CFS_IS_FROM_ALLOWED_IPS, true)`, return.
   - `CFS_IS_FROM_ALLOWED_IPS` is a PHP const array of exactly one IPv4 string, `<redacted IP>` (:56). Target config name: `CFS_IS_FROM_ALLOWED_IPS`. Matching is exact string equality.
5. Otherwise:
   - `writeErrorLog($db, $session['session_id'] ?? null, $endpoint, 'access', 'is_from used from a non-allowed IP: ' . ip)`.
   - `jsonExit(['status'=>0,'access_denied'=>1,'message'=>'Access denied.'])`, HTTP 200, **sealed** (the session is already verified).
- Called only by getLanguageStrings:9 and GetCountry:9, right after decryptEnvelope.

---

## 4. Random generators and normalizeMacId

- `generateRandomString($length=16)` (commonFns.php:109-118):
  - Charset `0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ` (62 chars).
  - Each char is `charset[random_int(0, 61)]`: CSPRNG, uniform, no modulo bias.
  - getSession uses length 32 for both `session_id` and `session_token` (getSession:17-18).
  - No collision or uniqueness check (schema unique key unknown, GAP-FND-4).
- `normalizeMacId(v)` (:338-345): `m = trim((string) v)`. Returns `m` if it matches `/^[A-Za-z0-9]{32,64}$/`, else `''`.
- Captcha code: §9b.

---

## 5. Crypto (byte-exact)

Constants (commonFns.php:184-187):
- `CFS_HKDF_INFO = 'cfs.session.v2'`
- `CFS_GCM_KEY_BYTES = 16`
- `CFS_GCM_IV_BYTES = 12`
- `CFS_GCM_TAG_BYTES = 16`

### 5a. Client public key in

`cfs_ecdh_session_key($clientPubB64, $sessionId)` (:218-243):
1. `raw = base64_decode((string) clientPubB64, true)`. This is strict standard base64 (`+/`) [PHP strict mode]:
   - Invalid characters such as `-` or `_` fail.
   - Whitespace is skipped.
   - Unpadded input is accepted unless the length mod 4 is 1.
2. `cfs_ec_public_from_raw(raw)` (:189-201):
   - Requires `is_string(raw) && strlen(raw) === 65 && raw[0] === "\x04"` (uncompressed point). Otherwise it returns false.
   - DER = hex `3059301306072a8648ce3d020106082a8648ce3d030107034200` followed by `raw`. This is the public SPKI header for id-ecPublicKey + prime256v1, BIT STRING of 66 bytes.
   - Wrapped as PEM: `-----BEGIN PUBLIC KEY-----\n` + `chunk_split(base64(DER), 64, "\n")` + `-----END PUBLIC KEY-----\n`.
   - `openssl_pkey_get_public(pem)`: OpenSSL rejects off-curve points, which gives false.
   - Target equivalent: import the 65-byte point as P-256 and reject invalid or off-curve points (e.g. Node `createPublicKey` on the same SPKI DER, or `ECDH.computeSecret` with validation).
3. If the peer is invalid, return `null`. getSession then gives the validation error (§9a).

### 5b. Server key and derivation

- `openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1'])` creates a fresh ephemeral key per session. On failure: `RuntimeException('EC key generation failed.')`.
- `shared = openssl_pkey_derive(peer, private)`: the raw ECDH shared secret, which is the 32-byte X coordinate.
- `serverPub = "\x04" . str_pad(x,32,"\0",LEFT) . str_pad(y,32,"\0",LEFT)` (:203-212): 65 bytes.
- If `shared === false`, or `strlen(shared) !== 32`, or serverPub is false: `RuntimeException('ECDH derivation failed.')`.
- `key = hash_hkdf('sha256', shared, 16, 'cfs.session.v2', (string) sessionId)` (:241). That is HKDF-SHA256 with IKM = 32-byte shared secret, L = 16, info = ASCII `cfs.session.v2`, salt = ASCII bytes of the 32-char session_id.
- Returned `server_pub = base64_encode(serverPub)`: standard alphabet, padded, 88 chars.
- Storage: `bin2hex(key)` gives 32 **lowercase** hex chars. It is stored in both `encrypt_key` and `decrypt_key` (getSession:25, :58-59).
- On read, `cfs_session_key` (:246-253) requires `/^[0-9a-f]{32}$/` (lowercase only; uppercase hex is rejected and returns null), then `hex2bin`.

### 5c. Seal

`sealGCM($plain, $key, $aad)` (:255-273):
- `iv = random_bytes(12)`.
- `openssl_encrypt((string)plain, 'aes-128-gcm', key, OPENSSL_RAW_DATA, iv, tag, (string)aad, 16)`.
- If cipher is `false`: `RuntimeException('Encryption failed.')`.
- Output: `base64_encode(iv ‖ ciphertext ‖ tag16)`. Standard alphabet, padded, no line breaks.
- AAD = ASCII session_id. No other framing.

### 5d. Open

`openGCM($blob, $key, $aad)` (:276-287):
- `raw = base64_decode((string)blob, true)` (strict, as in §5a).
- Return false if raw is false, or `strlen(raw) <= 28` (so the ciphertext must be at least 1 byte), or `strlen(key) !== 16`.
- `iv = raw[0..12)`, `tag = last 16 bytes`, `cipher = middle`.
- `openssl_decrypt(cipher,'aes-128-gcm',key,OPENSSL_RAW_DATA,iv,tag,(string)aad)` returns the plaintext, or false on authentication failure.

### 5e. JSON in sealed plaintexts

- `json_encode($payload)` is called with **no flags** (:302; getSession:72). Effects [PHP]:
  - `/` is escaped as `\/`.
  - Non-ASCII is escaped as `\uXXXX`.
  - Assoc arrays become objects; lists and empty arrays become `[]`.
  - PHP ints become JSON numbers; DB strings stay strings (§9 types).
- json_encode on invalid UTF-8 returns `false`, which seals `''` (GAP-FND-10).
- The client only `JSON.parse`s the plaintext, so semantic equality (key order + types) is sufficient. Byte equality is not observable.

---

## 6. decryptEnvelope and loadSession (exact order)

`decryptEnvelope($db, $post, $endpoint)` (commonFns.php:742-804):

**Inputs**
- `post = is_array(post) ? post : []`.
- `sessionId = trim((string)(post['session_id'] ?? ''))`. Leading/trailing whitespace is tolerated.
- `encData = (string)(post['enc_data'] ?? '')`. Not trimmed.

**Expire helper**
`expire(msg)` = `writeErrorLog($db, sessionId !== '' ? sessionId : null, endpoint, 'session', msg)`, then `jsonExit({status:0, session_expired:1, message:"Your session has expired. Please return to the VFS Global website and submit the form again."})`. This is HTTP 200 and **plaintext**, because `__enc_session` is not yet set.

**Checks, in order**

| # | Condition | Log message (type `session`) |
|---|---|---|
| 1 | `!preg_match('/^[A-Za-z0-9]{32}$/', sessionId) \|\| encData === ''` | `Invalid or expired session.` |
| 2 | `SELECT * FROM form_sessions WHERE session_id = :session_id AND status = 0 AND expires_on >= NOW() LIMIT 1` returns no row, or the row's encrypt_key fails `cfs_session_key` | `Invalid or expired session.` |
| 3 | `inner = json_decode((string) openGCM(encData, key, sessionId), true)` is not an array (false → `''` → null; a valid JSON scalar also fails) | `Envelope failed authentication.` |
| 4 | `macId = normalizeMacId(inner['mac_id'] ?? '')`; `loadSession(db, sessionId, inner['session_token'] ?? '', macId)` returns null | see below |
| 5 | `createdOn = strtotime(session['created_on'] ?? '')`; if `createdOn` is truthy and `time() - createdOn > 1800` (strict >) | `Session older than 30 minutes.` |

Notes on check 2: the DB row is `candidate`; `NOW()` is the MySQL clock.

Notes on check 4: the log message is `Session device mismatch.` if `macId !== '' && storedMac !== '' && !hash_equals(storedMac, macId)`, where `storedMac = normalizeMacId(candidate['mac_id'] ?? '')`. Otherwise it is `Invalid or expired session.`. A mac mismatch therefore takes precedence even when the token is also wrong.

Notes on check 5: `strtotime` parses the MySQL `Y-m-d H:i:s` string in PHP's default timezone, which is UTC per [DEC-008]. A NULL or unparseable `created_on` skips the check.

**Success path**
6. `$GLOBALS['__enc_session'] = session` (the full `SELECT *` row from loadSession). From here on, every `jsonExit` is sealed.
7. `payload = inner['data'] ?? null`. If it is not an array (JSON `null`, a string or a number), call `writeErrorLog(db, sessionId, endpoint, 'decrypt', 'Invalid payload.')` (lowercase "p"), then `jsonExit({status:0, message:"Invalid Payload"})`, which is **sealed**, HTTP 200.
   - JSON `{}` and `[]` both decode to a PHP array and are accepted.
8. Return `[payload, session]`.
   - `payload` is the decoded assoc array: objects become string-keyed arrays, with JSON types preserved (numbers become int/float, booleans become bool).

**loadSession($db, $sessionId, $sessionToken, $macId)** (:347-386)
- `sessionId = trim((string)…)`, `sessionToken = trim((string)…)`, `macId = normalizeMacId(macId)`. If any is `''`, return null.
- Query: `SELECT * FROM form_sessions WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 0 AND expires_on >= NOW() LIMIT 1`.
- No row: return null.
- It then requires `hash_equals((string)row.session_id, sessionId)`, and the same for `session_token` and `mac_id`. This is exact, case-sensitive, constant-time byte equality, and it neutralises case-insensitive or PAD-SPACE collation matches in SQL.
- Any mismatch: return null. Otherwise return the row.

**Timing note** [SRC + PHP]
- `created_on = NOW()` and `expires_on = DATE_ADD(NOW(), INTERVAL 30 MINUTE)` are written in one statement.
- With the same clock, the SQL check `expires_on >= NOW()` (inclusive) fails at the same second the PHP check `> 1800` would. "Session older than 30 minutes." is therefore reachable only with clock skew between PHP and MySQL, or with sub-second column precision (column type: GAP-FND-4).
- There is no sliding renewal: IamLive does not write.

---

## 7. Response transport: jsonExit and sealing

`jsonExit($payload, $code = 200)` (commonFns.php:295-310):
- `session = $GLOBALS['__enc_session'] ?? null`. `key = is_array(session) ? cfs_session_key(session) : null`.
- If a key exists, `payload = ['enc_data' => sealGCM(json_encode(payload), key, session['session_id'])]`. That is a single key, with no `status` alongside it. The AAD is the session_id as stored in the DB row.
- Then `http_response_code(code)`, `header('Content-Type: application/json')`, `echo json_encode(payload)` with no flags, and exit.

Plaintext replies (before verification):
- cors 400/403/415.
- enforceAllowedHost 403.
- All getSession replies.
- getCaptcha "Captcha is unavailable.".
- All decryptEnvelope expire replies.
- Exception replies thrown before `__enc_session` is set, e.g. a DB error in decryptEnvelope's query.

Sealed replies (after `__enc_session` is set):
- "Invalid Payload".
- is_from denial.
- All endpoint success and business-error replies.
- Exception replies after verification.

HTTP status: 200 for all of these except the cors codes and the 403 from enforceAllowedHost.

getSession does not use jsonExit on success (§9a).

---

## 8. writeErrorLog (commonFns.php:317-336)

- Statement: `INSERT INTO error_log (session_id, endpoint, error_type, message, ip_address, created_on) VALUES (:session_id, :endpoint, :error_type, :message, :ip_address, NOW())`.
- Values: `session_id` as passed (null becomes SQL NULL), `endpoint`, `error_type`, `message`, `ip_address = getRealIpAddr()` (raw, possibly the whole XFF list).
- No truncation or sanitising. Column lengths and strict-mode behaviour: GAP-FND-4.
- Failure: `catch (Exception $e) { error_log($e->getMessage()); }`. The failure is swallowed and the caller continues.

FND log calls (type → messages):
- `host`: `Request host is not allowed.`
- `session`: `Invalid or expired session.`, `Envelope failed authentication.`, `Session device mismatch.`, `Session older than 30 minutes.`
- `decrypt`: `Invalid payload.`
- `validation`:
  - getSession: `mac_id missing.`, `Invalid client public key.`
  - GetCity/getReason: `country_id missing.`
  - getReason: `mission_id missing.`
- `exception`: `Session create failed.`, `getCaptcha failed.`, `IamLive failed.`, `GetCity failed.`, `getReason failed.`, `getLanguageStrings failed.`, `GetCountry failed.`
- `access`: is_from message (§3); `Country and mission combination was not found.`; `Partner and skill configuration is missing.`
- `config`: `No language configured for the mission map.`
- `update`: `Unable to store captcha.`
- `image`: `Unable to render captcha.`

Exception branches pass `$post['session_id'] ?? null` **raw** (untrimmed). getSession passes null. Every exception branch also calls PHP `error_log($e->getMessage())`.

---

## 9. Endpoints

Result types: under emulated prepares, pdo_mysql returns strings for all columns on PHP < 8.1. On PHP ≥ 8.1 (mysqlnd) it returns native int/float for numeric columns [PHP]. The server PHP version is unknown, so the JSON type (string vs number) of every DB-sourced ID or flag below is **GAP-FND-1**.

Values the code builds itself are always ints: `status`, `alive`, `session_expired`, `access_denied`, `language_locked`, `country_required`, `no_language_configured`.

### 9a. getSession (getSession/index.php)

1. `macId = normalizeMacId(post['mac_id'] ?? '')` (:11). If `''`, log `validation` / `mac_id missing.` and reply `{status:0, message:"Unable to start session."}` (plaintext, :12-15).
2. `sessionId`, `sessionToken` = `generateRandomString(32)` each (:17-18).
3. `handshake = cfs_ecdh_session_key(post['client_pub'] ?? '', sessionId)` (:20). If null, log `validation` / `Invalid client public key.` and reply with the same "Unable to start session." (:21-24).
4. `keyHex = bin2hex(key)`. INSERT (:27-63), statement exactly:

   ```
   INSERT INTO form_sessions (session_id, session_token, mac_id, encrypt_key, decrypt_key, ip_address, user_agent, expires_on, status, created_on)
   VALUES (:session_id, :session_token, :mac_id, :encrypt_key, :decrypt_key, :ip_address, :user_agent, DATE_ADD(NOW(), INTERVAL 30 MINUTE), 0, NOW())
   ```

   - `ip_address = getRealIpAddr()`.
   - `user_agent = HTTP_USER_AGENT ?? ''`, raw and untruncated.
   - The return value is not checked. A PDO error throws to step 6.
5. Success (:67-74): `Content-Type: application/json`, then `echo json_encode({status:1, session_id, server_pub, enc_data: sealGCM(json_encode({session_token}), key, sessionId)})` (key order exactly this), HTTP 200, exit.
6. `catch (Throwable)` (:75-79):
   - Covers RuntimeExceptions from key generation, derivation or encryption, and PDO errors.
   - PHP `error_log` message; log `exception` / `Session create failed.` with session_id null.
   - Reply `{status:0, message:"Something went wrong. Please try again later."}` (plaintext).
- No is_from guard. No session check. The host allow-list applies (§2).

### 9b. getCaptcha (getCaptcha/index.php)

1. If `!function_exists('imagecreate')`, reply plaintext `{status:0, message:"Captcha is unavailable."}` (:78-80). This happens before decryption.
2. `decryptEnvelope(..., 'getCaptcha')` (:82). The payload is unused but must be an array.
3. Code (:85-90): 6 chars, each `'bcdfghjkmnpqrstvwxyz23456789'[mt_rand(0, 27)]`.
   - The set is 28 chars: lowercase consonants without l, plus digits 2-9.
   - mt_rand is the Mersenne Twister and not cryptographic (GAP-FND-9).
4. Update (:92-105):

   ```
   UPDATE form_sessions SET captcha_code = :captcha_code WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 0
   ```

   - Params come from the verified session row (`mac_id ?? ''`).
   - [DEC-005] The local DBQuery returns `true` for any non-SELECT. The `!$updated` branch (log `update` / `Unable to store captcha.` → "Unable to create captcha.") is **unreachable**, including when 0 rows match. DB errors throw to step 7.
5. Image `cfs_create_captcha_image(code)` (:15-73):
   - Canvas: `imagecreate(200,70)` (palette image). The first colour allocated, white (255,255,255), is the background.
   - Ink: `#142864`, i.e. rgb(20,40,100).
   - 50 filled ellipses: centre `(mt_rand(0,200), mt_rand(0,70))` (bounds inclusive, x drawn first), width 2, height 3, ink.
   - 18 lines: `(mt_rand(0,200), mt_rand(0,70)) → (mt_rand(0,200), mt_rand(0,70))`, evaluated in that order, ink, default thickness 1.
   - Font: `getCaptcha/monofont.ttf`, which exists in the snapshot. Fallback path `api/monofont.ttf`.
   - TTF branch, when the file exists and `imagettftext` exists:
     - `size = (int)(70*0.56) = 39` (points; GD default 96 dpi, about 52 px).
     - `box = imagettfbbox(39, 0, font, code)`, `textW = |box[4]-box[0]|`, `textH = |box[5]-box[1]|`.
     - `x = (int)((200-textW)/2)`, `y = (int)((70+textH)/2) - 4`.
     - Draw with `imagettftext(img, 39, angle 0, max(4,x), y, ink, font, code)`.
   - Otherwise `imagestring(img, 5, 20, 25, code, ink)` (built-in GD font 5).
   - Output: `imagejpeg(img, null, 92)` via an output buffer. An empty result gives `''`.
   - Pixel-exact reproduction is not possible across rasterisers; target visual parity only (GAP-FND-8).
6. If the binary is empty: log `image` / `Unable to render captcha.` and reply sealed `{status:0, message:"Unable to create captcha."}` (:113-116). Otherwise reply sealed `{status:1, captcha_image:"data:image/jpeg;base64," + base64_encode(binary)}` (:118-121).
7. `catch (Exception)`: log `exception` / `getCaptcha failed.` and reply `{status:0, message:"Something went wrong. Please try again later."}` (:122-126).
- Every successful call overwrites `captcha_code`.

### 9c. IamLive (IamLive/index.php)

- Runs `decryptEnvelope(..., 'IamLive')`, then replies sealed `{status:1, alive:1}` (:8-13).
- No DB write: it does not extend expires_on.
- `catch (Exception)`: log `exception` / `IamLive failed.` and reply `{status:0, session_expired:1, message:"Your session has expired. Please return to the VFS Global website and submit the form again."}` (:14-21). This is sealed only if the exception came after verification.

### 9d. GetCity (GetCity/index.php)

1. Envelope (:8). `countryId = trim(payload['country_id'] ?? '')`, `missionId = trim(payload['mission_id'] ?? '')` (:9-10).
   - Numbers and bools are coerced to string (`true` becomes "1", `false` becomes ""). An array is a TypeError on PHP 8 (GAP-FND-1). No int cast.
2. If `countryId === ''`: log `validation` / `country_id missing.` and reply sealed `{status:0, message:"Please select a country."}` (:12-15).
3. SQL (:17-32):

   ```
   SELECT DISTINCT cl.city_id, cl.city_name, cm.country_id, cm.mission_id FROM city_map cm INNER JOIN city_list cl ON cl.city_id = cm.city_id WHERE cm.country_id = :country_id AND cm.status = 1
   ```

   - Append ` AND cm.mission_id = :mission_id` only if `missionId !== ''` (mission_id is optional).
   - Then append ` ORDER BY cl.city_name ASC`.
   - No check against the session's resolved maps (CHG-007 is the approved change, not legacy).
4. Reply sealed `{status:1, cities: rows ?: []}`. Row keys: `city_id, city_name, country_id, mission_id`.
5. `catch`: log `exception` / `GetCity failed.` and reply "Something went wrong. Please try again later."

### 9e. getReason (getReason/index.php)

- Inputs are coerced as in GetCity (:9-10).
- Empty `country_id`: log `validation` / `country_id missing.` and reply "Please select a country." (:12-15).
- Then empty `mission_id`: log `validation` / `mission_id missing.` and reply "Please select a city." (:17-20).
- SQL (:22-35):

  ```
  SELECT rl.reason_id, rl.reason_name, rl.reason_code, rl.is_others FROM reason_list_map rlm INNER JOIN reason_list rl ON rl.reason_id = rlm.reason_id WHERE rlm.status = 1 AND rl.status = 1 AND rlm.country_id = :country_id AND rlm.mission_id = :mission_id ORDER BY rl.is_others ASC, rl.reason_name ASC
  ```

- Reply sealed `{status:1, reasons: rows ?: []}`.
- `catch`: log `exception` / `getReason failed.` and the generic message.

---

## 10. getLanguageStrings and mission resolution

### 10a. Endpoint (getLanguageStrings/index.php)

Order:
1. Envelope (:8).
2. is_from guard (:9).
3. `countryCode = strtolower(trim(payload['country_code'] ?? ''))`, `missionCode = strtolower(trim(payload['mission_code'] ?? ''))`, `referrer = trim(payload['referrer'] ?? '')` (:11-13). The client's `language_code` and other keys are **ignored**.
4. `maps = resolveMissionMaps(db, referrer, countryCode, missionCode)` (:18).
5. `domainOnly = cfs_referrer_is_origin_only(referrer) && (countryCode === '' || missionCode === '')`. This uses the **payload** codes, not the reparsed ones.
   - `countryRequired = (domainOnly && count(maps) > 1) ? 1 : 0` (:19-20).
6. `map = countryRequired ? null : (maps[0] ?? null)`. `partnerId = intval(map.partner_id ?? 0)`, `skillId = intval(map.skill_id ?? 0)` (:22-24).
7. Lines 26-31 backfill `countryCode`/`missionCode` from `map`, but the values are **never used** afterwards (dead code).
8. Languages:
   - If `countryRequired`:

     ```
     SELECT language_id, language_name, language_code FROM language_master WHERE language_code = 'en' LIMIT 1
     ```

     (:35-40). `?: []`.
   - Else if `partnerId > 0 && skillId > 0` (:42-65):

     ```
     SELECT lmas.language_id, MAX(lmas.language_name) AS language_name,
       MAX(CASE WHEN map_lang.language_id IS NOT NULL THEN COALESCE(NULLIF(lmap.language_code, ''), lmas.language_code) ELSE lmas.language_code END) AS language_code
     FROM language_map lmap
     INNER JOIN language_master lmas ON lmas.language_id = lmap.language_id
     LEFT JOIN language_master map_lang ON map_lang.language_code = lmap.language_code
     WHERE lmap.partner_id = :partner_id AND lmap.skill_id = :skill_id AND (lmap.is_live = 1 OR lmap.is_live IS NULL)
     GROUP BY lmas.language_id
     ORDER BY MIN(COALESCE(lmap.order_by, 99)) ASC, MAX(lmas.language_name) ASC
     ```

   - Else `[]`.
9. If languages are empty (:69-77): log `config` / `No language configured for the mission map.` and reply sealed `{status:0, no_language_configured:1, error_code:"err_no_language_configured", message:"Invalid Request"}`.
   - This includes the case where no maps match: partnerId is 0.
10. Default and lock (:80-107):
    - `urlLanguage = cfs_canonical_lang_code(referrerLanguageCode(referrer))`.
    - If it is non-empty, the first language in list order with `canonical(lang.language_code) === urlLanguage` is selected and `languageLocked = 1`.
    - Otherwise the first with canonical code `'en'` is selected.
    - Otherwise `languages[0]`.
    - `languageCode = (string) selected.language_code` (raw DB value, not canonical).
    - If locked, `languages = [selected]`.
11. IDs (:109-123):
    - `languageIds = array_values(array_unique(intval(language_id) of languages))`. This uses the reduced list when locked.
    - For each of `'en','fr','sv'`, in order, run `SELECT language_id FROM language_master WHERE language_code = :language_code LIMIT 1`. If `intval(...) > 0` and the ID is not already present (strict), append it.
12. Strings (:125-141), if the IDs are non-empty: `SELECT string_id, string_code, language_id, string_type, language_string, language_code FROM language_strings WHERE language_id IN (:id0,:id1,…)`. No ORDER BY: the row order is DB-defined (GAP-FND-3) and matters for the client's first match (§12h).
13. Scripts (:143-163): `SELECT language_id, language_code, script_key, allowed_regex FROM pii_language_script WHERE status = 1 AND language_id IN (:sid0,…)`. Wrapped in its own `try/catch (Exception)`, which falls back to `[]`.
14. Reply sealed (:165-173), in this order:

    ```
    {status:1, default_language_code: string, language_locked: 0|1, country_required: 0|1,
     language_list: [{language_id, language_name, language_code}],
     language_strings: [{string_id, string_code, language_id, string_type, language_string, language_code}],
     language_scripts: [{language_id, language_code, script_key, allowed_regex}]}
    ```

    - All three are JSON arrays (lists), not keyed objects.
15. `catch`: log `exception` / `getLanguageStrings failed.` and the generic message.

### 10b. parseReferrerCodes(value) (commonFns.php:466-497)

- Defaults: `country = ''`, `language = 'en'`, `mission = ''`.
- `raw = trim((string) value)`. If `''`, return the defaults.
- `path = raw`. If raw starts with `http://` or `https://` (case-insensitive), `path = (string) parse_url(raw, PHP_URL_PATH)`. The query and fragment are excluded, a missing path gives `''`, and a parse failure gives `''`.
  - For a non-URL raw value the whole string is the path, so `visa.example/x/y/z` gives segment 0 = `visa.example`.
- `parts = array_values(array_filter(explode('/', path), p => p !== ''))`.
- Assign each value only if `!empty(parts[i])`. PHP `empty("0")` is true, so a segment exactly `"0"` is skipped and the default kept:
  - `country = strtolower(parts[0])`
  - `language = strtolower(parts[1])` (no format validation)
  - `mission = strtolower(parts[2])`
- No percent-decoding.

### 10c. referrerLanguageCode(value) (:520-536)

- Same path extraction as §10b.
- `seg = trim((string)(parts[1] ?? ''))`.
- Return `seg` (original case) if it matches `/^[a-z]{2,3}([_-][a-z]{2,4})?$/i`, else `''`.

### 10d. cfs_canonical_lang_code(code) (:502-513)

- `raw = strtolower(str_replace('_','-',trim((string) code)))`. If `''`, return `''`.
- If `raw === 'zh'` or raw starts with `'zh-'`: return `'zh-tw'` when raw is exactly `'zh-tw'` or `'zh-hant'`, otherwise `'zh'`.
- Aliases: `tn` → `th`, `ind` → `id`, `bur` → `my`. Anything else is returned as raw.

### 10e. resolveMissionMaps(db, referrerUrl, countryCode, missionCode) (:595-652)

1. Trim the referrer. Lowercase and trim both codes.
2. If **either** code is `''`, **both** are replaced: `[countryCode, , missionCode] = parseReferrerCodes(referrer)` (:601-603). A supplied code is discarded if its partner is empty.
3. If the referrer is non-empty (:607-617):

   ```
   SELECT * FROM mission_country_map WHERE status = 1 AND referer_url IS NOT NULL AND referer_url != '' AND partner_id > 0 AND skill_id > 0 AND :referer LIKE CONCAT(referer_url, '%')
   ```

   - The param is the whole trimmed referrer, query string included. `?: []`.
   - LIKE semantics: `%`, `_` and `\` inside a stored `referer_url` act as wildcard/escape characters. Case sensitivity follows the column collation (GAP-FND-2). No ORDER BY (GAP-FND-3).
   - Keep the SQL verbatim in the target to preserve this.
   - If the result is non-empty and `missionCode !== ''`: keep only rows where `strtolower(row.mission_code) === missionCode`. **Only if that subset is non-empty** does it replace maps; otherwise all LIKE rows are kept. The country code is not used to filter (:619-626).
4. If maps are empty and both codes are non-empty (:629-643):

   ```
   SELECT * FROM mission_country_map WHERE status = 1 AND UPPER(country_code) = UPPER(:country_code) AND UPPER(mission_code) = UPPER(:mission_code) AND partner_id > 0 AND skill_id > 0
   ```

5. If maps are empty, `countryCode === ''` (after step 2) and `cfs_referrer_is_origin_only(referrer)`, then `maps = cfs_domain_only_maps(db, referrer)` (:647-649).
6. Return `cfs_unique_mission_maps(maps)`.

### 10f. Helpers

- `cfs_referrer_is_origin_only(url)` (:726-734): url trimmed. It must match `#^https?://#i`, have `cfs_url_host(url) !== ''`, and have `trim((string)parse_url(url, PATH), '/') === ''`.
  - `https://x.com`, `https://x.com/`, `https://x.com//` and `https://x.com/?a=1` are all true.
- `cfs_url_host(url)` (:713-723): trim; `''` stays `''`. Prefix `https://` if the url has no `http(s)://` scheme. Return `strtolower(parse_url(host))`; `www.` is kept.
- `cfs_strip_www(h)` (:695-699): removes one leading `www.` (case-sensitive; the input is already lowercased).
- `cfs_is_vfsglobal_domain_referrer(url)` (:702-710): origin-only and host is `vfsglobal.com` or ends with `.vfsglobal.com`.
- `cfs_domain_only_maps(db, url)` (:664-693):

  ```
  SELECT mcm.* FROM mission_country_map mcm WHERE mcm.status = 1 AND mcm.partner_id > 0 AND mcm.skill_id > 0 AND LOWER(TRIM(mcm.mission_code)) = :mission_code AND EXISTS (SELECT 1 FROM language_map lmap INNER JOIN language_master lmas ON lmas.language_id = lmap.language_id WHERE lmap.partner_id = mcm.partner_id AND lmap.skill_id = mcm.skill_id AND (lmap.is_live = 1 OR lmap.is_live IS NULL))
  ```

  - Param `mission_code = 'swe'` (const `CFS_MISSION_CODE`, :655).
  - If the referrer is a vfsglobal domain, return all rows.
  - Otherwise `refHost = strip_www(url_host(url))`; keep rows where `refHost !== '' && strip_www(url_host(row.referer_url ?? '')) === refHost`.
- `cfs_mission_map_has_partner_skill(row)` (:555-562): `intval(partner_id) > 0 && intval(skill_id) > 0`.
- `cfs_unique_mission_maps(rows)` (:564-579):
  - Skip non-arrays and rows without partner/skill.
  - `k = (string)country_id . ':' . (string)mission_id`; skip if either part is `''`.
  - `unique[k] = row`. **PHP quirk:** overwriting an existing key keeps the key's first-insertion position but stores the **last** row's value.
  - Returns `array_values` (a list in first-seen key order).
- `cfs_mission_map_pair_sql(maps, &params, alias='mcm')` (:581-593):
  - For index i (0-based over `array_values(maps)`): part `(mcm.country_id = :map_cid_i AND mcm.mission_id = :map_mid_i)`, with `params[map_cid_i] = map.country_id ?? 0` and `params[map_mid_i] = map.mission_id ?? 0` (raw DB values).
  - Returns `'(' . implode(' OR ', parts) . ')'`, or `'1=0'` when there are no maps.

---

## 11. GetCountry (GetCountry/index.php)

1. Envelope (:8), then the is_from guard (:9).
2. Inputs: `referrer = trim(payload.referrer ?? '')`; `countryCode`/`missionCode` lowercased and trimmed (:11-13).
3. `deny(reason)` = log `access` / `reason`, then sealed `{status:0, access_denied:1, message:"Access denied."}` (:15-22).
4. `maps = resolveMissionMaps(...)`. If empty, `deny('Country and mission combination was not found.')` (:24-27).
5. The per-map partner/skill check `deny('Partner and skill configuration is missing.')` (:29-33) is **unreachable**: unique maps are already filtered.
6. SQL (:35-53), with `<pairSql>` from §10f:

   ```
   SELECT DISTINCT cl.country_id, cl.country_name, cl.country_code, cl.iso2_code, cl.country_code AS iso_country_code, mcm.mission_id, mcm.mission_code, mcm.country_code AS map_country_code
   FROM mission_country_map mcm INNER JOIN country_list cl ON cl.country_id = mcm.country_id
   WHERE mcm.status = 1 AND mcm.partner_id > 0 AND mcm.skill_id > 0 AND <pairSql>
   ORDER BY cl.country_name ASC
   ```

   - If the result is empty, deny with the same "not found" message (:55-57).
7. Tracking links (:59-129), all inside `try { … } catch (Exception) { linksByKey = [] }`:
   - `missionIds` = rows where `!empty(row.mission_id)` (so `"0"` and `0` are excluded), `intval`'d, then `array_filter` + `array_unique` + `array_values`. `countryIds` is built the same way.
   - Only if both lists are non-empty: placeholders `:mid0..`, `:cidN..`. Primary query:

     ```
     SELECT mission_id, country_id, language_id, language_code, track_application_url, terms_conditions_url FROM tracking_link_map WHERE active_status = 1 AND mission_id IN (…) AND country_id IN (…) ORDER BY language_code ASC
     ```

   - On Exception, the same query with `WHERE status = 1`. If that also throws, the outer catch gives empty links. Neither failure is logged.
   - Group by `intval(mission_id) . ':' . intval(country_id)` and append `{language_id, language_code, track_application_url, terms_conditions_url}` (raw values) in query order.
8. Each country row gets `language_links = linksByKey[intval(row.mission_id).':'.intval(row.country_id)] ?? []` (:131-135).
   - The key order is **mission:country** here, unlike the maps' country:mission.
9. `language_code = parseReferrerCodes(referrer)[1]`: the second path segment lowercased, or `'en'`. It is never `''`, so the `!== '' ? : 'en'` is redundant (:137, :146).
10. `country_code`/`mission_code` in the reply (:138-145):
    - Collect `array_values(array_unique(array_map('strval', array_column(maps, 'country_code'))))` (raw DB case; array_unique is case-sensitive).
    - If exactly 1 unique value, return it. Otherwise return the payload code (lowercased), or `''`.
    - `mission_code` works the same way.
11. Reply sealed:

    ```
    {status:1, countries:[{country_id, country_name, country_code, iso2_code, iso_country_code, mission_id, mission_code, map_country_code, language_links:[…]}], country_code, mission_code, language_code}
    ```

    - Field order as listed. `countries` is a list.
12. `catch`: log `exception` / `GetCountry failed.` and the generic message.

---

## 12. Client (assets/index-Cvg7Zbx3.js)

### 12a. In-memory state `K` (L11)

`K = {session_id:null, session_token:null, mac_id:null, encrypt_key:null, country_id:null, country_name:null, country_code:null, mission_code:null, city_id:null, city_name:null, mission_id:null, language_list:[], language_strings:[], language_scripts:{}, selected_language:"en", selected_language_id:null, language_locked:false, country_required:false, language_code:null, referrer:null, referrer_locked:false, referrer_is_from:false, field_rules:{}}`

- Nothing except mac_id is persisted.
- `encrypt_key` holds the non-extractable CryptoKey.

### 12b. mac_id (L27)

- Constant `AE = "cfs_form_mac_id"`. Validator `tL = /^[A-Za-z0-9]{32,64}$/`; `NE(a) = tL.test(String(a||""))`.
- Generator `aL()`: same 62-char charset as the server. It fills a `Uint8Array(32)` with `crypto.getRandomValues`, and each char is `charset[byte % 62]` (modulo bias). 32 chars.
- `xk(storage)`: `try { v = storage.getItem(AE); return NE(v) ? v : "" } catch { "" }`.
- `Ok(storage, v)`: `try { storage.setItem(AE, v) } catch {}`.
- `DE()`:
  1. If `NE(K.mac_id)`, return it.
  2. Otherwise read `xk(localStorage)`, else `xk(sessionStorage)`, else generate with `aL()`.
  3. Then **always** write it to both localStorage and sessionStorage, set `K.mac_id`, and return.
- Note: the `window.localStorage` property access itself is outside the try.

### 12c. WebCrypto (L27)

- `zk = {name:"ECDH", namedCurve:"P-256"}`, `nL = "cfs.session.v2"`, `no = 12`. `Rl` is a TextEncoder (UTF-8); `iL` is a TextDecoder.
- `LE` = bytes to `btoa` (standard base64, padded). `ME` = `atob(String(a||""))` to bytes.
- `ki()` throws `"Secure crypto is not available in this browser."` when `crypto.subtle` is missing.
- `rL()`:
  - `generateKey(zk, false, ["deriveBits"])`, then `exportKey("raw", publicKey)` (65-byte uncompressed point). Returns `{publicKey: LE(raw), finish}`.
  - `finish(serverPubB64, sessionId)`:
    1. `importKey("raw", ME(serverPub), zk, false, [])`
    2. `deriveBits({name:"ECDH", public}, privateKey, 256)`
    3. `importKey("raw", bits, "HKDF", false, ["deriveKey"])`
    4. `deriveKey({name:"HKDF", hash:"SHA-256", salt: UTF8(String(sessionId)), info: UTF8("cfs.session.v2")}, hkdfKey, {name:"AES-GCM", length:128}, false, ["encrypt","decrypt"])`
- `oL(obj, key, aad)` (seal):
  - `iv = getRandomValues(12)`.
  - `encrypt({name:"AES-GCM", iv, additionalData: UTF8(String(aad)), tagLength:128}, key, UTF8(JSON.stringify(obj)))`.
  - Output `LE(iv ‖ ct‖tag)`.
- `UE(b64, key, aad)` (open):
  - `bytes = ME(b64)`. If `length <= 28`, throw `"Unable to decrypt response."`.
  - `decrypt({iv: bytes[0..12), additionalData, tagLength:128}, key, bytes[12..])`, then `JSON.parse(TextDecoder)`.
- `lL`/`sL` throw `"Encryption key is not available."` when `K.encrypt_key` or `K.session_id` is missing.

### 12d. Envelope (L27)

- `uL(data={})` returns `{session_id: K.session_id, enc_data: await lL({session_token: K.session_token, mac_id: DE(), data})}`.
- Inner key order: `session_token, mac_id, data`.

### 12e. HTTP and response handling (L27)

- `cL = {uat:"https://uat.mioot.com/vfseu_mioot/forms/CFS/api/"}`; `qE = axios.create({baseURL: cL.uat, headers:{"Content-Type":"application/json"}})`.
- Endpoint paths include a trailing slash: `getSession/`, `GetCountry/`, `GetCity/`, `getReason/`, `getLanguageStrings/`, `getCaptcha/`, `IamLive/`.
- `fL()` dispatches `window` Event `"sessionExpired"`. `mL()` dispatches `"accessDenied"`.
- `hL(a)` is true when `a` is an object and any of:
  - `a.access_denied === 1`
  - `a.error === "Forbidden - Origin not allowed"`
  - `a.status === 0 && /access denied/i.test(String(a.message||""))`
- `oc(a)`:
  1. Not an object: return `{status:0, message:"Invalid server response."}`.
  2. If `a.enc_data` is truthy: `n = await sL(a.enc_data)`. On error, `console.error("Decrypt response Error:", e)` and return `{status:0, message:"Unable to read server response."}`. No access-denied or expired detection happens on that path.
  3. Else if `a.status === 1`: return `{status:0, message:"Invalid server response."}` (plaintext success is rejected).
  4. Then: if `hL(n)`, call `mL()` and return `{...n, access_denied:1, status:0}`. Otherwise, if `n.session_expired === 1`, call `fL()`. Return `n`.
- `_i(path, data)`:
  - `body = await uL(data)` runs **outside** the try, so sealing errors propagate to the caller's catch.
  - `try { return await oc((await qE.post(path, body)).data) }`.
  - `catch(e) { s = await oc(e.response?.data); if s.session_expired===1 || s.access_denied===1 return s; throw e }`. axios rejects non-2xx, which is how the 403 bodies reach `oc`.
- Per-call wrappers return `{status:0, message:…}` on throw:

  | Wrapper | Call | Message |
  |---|---|---|
  | `pL` | getSession | `Network error while creating session.` |
  | `gL` | GetCountry | `Network error while fetching countries.` |
  | `bL(country_id, mission_id)` | GetCity | `Network error while fetching cities.` |
  | `vL` | getReason | `Network error while fetching reasons.` |
  | `Ck` | getLanguageStrings | `Network error while fetching languages.` |
  | `wL` | getCaptcha, body `{}` | `Network error while loading captcha.` |
  | `SL` | IamLive, body `{}` | `Network error while checking session.` |

  Each also logs `console.error("<Name> Error:", e)`.
- `pL()` (getSession):
  - `a = await rL()`; `r = (await qE.post("getSession/", {client_pub: a.publicKey, mac_id: DE()})).data || {}`. This request is plaintext.
  - If `r.status !== 1 || !r.session_id || !r.server_pub || !r.enc_data`, return `await oc(r)`.
  - `key = await a.finish(r.server_pub, r.session_id)`; `s = await UE(r.enc_data, key, r.session_id)`.
  - If `s?.session_token`, return `{status:1, session_id, session_token, encrypt_key: key}`. Otherwise return `{status:0, message:"Unable to start session."}`.
  - `catch`: `n = await oc(e.response?.data)`. Return `n` if it is access_denied or session_expired, else `{status:0, message:"Network error while creating session."}`.

### 12f. Referrer resolution (L27)

- `jk()` returns true when `h = location.hostname.toLowerCase()` is `"localhost"`, is `"127.0.0.1"`, or `h.includes("uat.")`.
- `EL(url)` (client parse):
  - Defaults `{country_code:"", language_code:"en", mission_code:""}`; an empty url returns the defaults.
  - If `/^https?:\/\//i` matches, path = `new URL(url).pathname || ""`. If `new URL` throws, path = url.
  - `parts = path.split("/").filter(Boolean)`. `parts[0]`, `[1]`, `[2]` are lowercased into country, language, mission when truthy.
  - Differences from PHP §10b: a `"0"` segment is accepted in JS but skipped in PHP; `new URL` percent-encodes and normalises dot segments, PHP does not.
- `_L()` returns `{country_code: lower(K.country_code||""), language_code: lower(K.language_code||K.selected_language||"en"), mission_code: lower(K.mission_code||""), referrer: K.referrer||"", is_from: K.referrer_is_from ? 1 : 0}`.
- `jc(search = location.search)`:
  1. If `K.referrer_locked`, return `_L()`.
  2. `q = new URLSearchParams(search)`; `r = String(q.get("referrer")||"").trim()`; `isMioot = String(q.get("is_from")||"").trim().toLowerCase() === "mioot"`.
  3. `s = (jk() || isMioot) ? r : ""`; `u = s || String(document.referrer||"").trim()`.
  4. Return `{...EL(u), referrer: u, is_from: (s && !jk()) ? 1 : 0}`. is_from is 1 only when the query referrer was used on a non-UAT, non-local host.
- `xL(v)`: `K.referrer = v.referrer||""`, `K.country_code = v.country_code||""`, `K.mission_code = v.mission_code||""`, `K.language_code = v.language_code||"en"`, `K.referrer_is_from = v.is_from===1`, `K.referrer_locked = true`.
- `OL()`: if the URL has neither a `referrer` nor an `is_from` param, return. Otherwise `history.replaceState(history.state, "", pathname + (hash||""))`. This drops the **entire** query string.

### 12g. Bootstrap `Ut` (L29, inside `rw`)

- Runs once per page load: guard is the module flag `iw` in `useEffect([], …)`.
- Router basename is `/vfseu_mioot/forms/CFS/` (L29 `V4`).

Steps:
1. `s(true)` (loading); `f("")` (clear error).
2. `V = jc()`. Set `K.referrer`, `K.country_code`, `K.mission_code`, `K.language_code` from V, and `K.referrer_is_from = V.is_from===1`. If `!V.referrer`, dispatch `accessDenied` and return.
3. `W = await pL()`. If `access_denied===1 || session_expired===1`, return. If `status !== 1`, `f(W.error_code || W.message || "err_session")` and return. Otherwise set `K.session_id`, `K.session_token`, `K.encrypt_key`.
4. `ge = await Ck({language_code: V.language_code||"en", country_code, mission_code, referrer, is_from: V.is_from||0})`.
   - Denied or expired: return.
   - If `ge.no_language_configured===1 || (ge.status===1 && language_list is empty)`: `K.language_list = []`, `K.language_locked = false`, `m(ge.message || "Please configure the language and contact the administrator.")`, return.
   - If `ge.status===1`: `K.country_required = ge.country_required===1`; `nw(ge, ge.default_language_code || V.language_code)`.
   - Any other `status:0` (e.g. generic error or "Invalid Payload") is **silently ignored** and bootstrap continues.
5. `Te = await gL({country_code, mission_code, referrer, is_from: V.is_from||0})`.
   - Denied or expired: return.
   - If `status !== 1` or countries are empty: dispatch `accessDenied` and return.
6. `_(countries)`.
7. `xL({...V, country_code: Te.country_code||V.country_code, mission_code: Te.mission_code||V.mission_code, language_code: Te.language_code||V.language_code})`.
8. `OL()`. Then `navigate({pathname: n.pathname||"/", search:""}, {replace:true})`.
9. If exactly 1 country, `await Ba({value: country_id, label: country_name, name: country_name, country_code, iso2_code: ||"", iso_country_code: iso_country_code||country_code, language_links: Array.isArray ? … : [], mission_id, mission_code: ||"", map_country_code: ||""})`.
- `catch`: `f("err_session")`. `finally`: `s(false)`.

`nw(ge, code)` (L29):
- `K.language_list = ge.language_list||[]`; `K.language_locked = ge.language_locked===1`; `K.language_strings = ge.language_strings||[]`.
- `K.language_scripts` = object keyed by `lower(language_code)`; the last row wins.
- Selection: the first language whose `lower(language_code) === lower(code||"en")`, else the first `"en"`, else `[0]`. Then `dS(sel)`, which sets `K.selected_language`/`_id` and dispatches `CustomEvent("languageChanged", {detail:{userInitiated:false}})`.
- The `pii_client_rules` hook is dropped per the orchestrator's decision.

Country select `Ba(V)` (L29):
- Reset dependent state. Set `K.country_id = V.value`, `K.country_name`, `K.country_code = V.iso_country_code` (country_list code), `K.mission_id = V.mission_id`. Return if there is no value or no session.
- If `K.country_required`:
  - `K.mission_code = V.mission_code || K.mission_code`.
  - `ge = Ck({country_code: V.map_country_code||V.country_code, mission_code: V.mission_code, referrer: K.referrer||"", is_from: K.referrer_is_from?1:0})`.
  - Denied or expired: return.
  - If `status !== 1` or the list is empty: `f(ge.message || "Please configure the language and contact the administrator.")` and return.
  - Otherwise `nw(ge, K.selected_language)`.
- Then `W = bL(V.value, V.mission_id)`. If `status !== 1`, `f(W.error_code||W.message||"err_cities")`. Otherwise set cities. `catch`: `"err_cities"`.

City select `Yt(V)`:
- Set `K.city_id`, `K.city_name`, `K.mission_id = V.mission_id`.
- `vL(K.country_id, V.mission_id)`. If `status !== 1`, `f(error_code||message||"err_reasons")`. `catch`: `"err_reasons"`.

Captcha `Kt()`:
- Requires `K.session_id`. Calls `wL()`. If `status===1 && captcha_image`, show it. Otherwise clear it and set the error `err_captcha_unavailable`.
- Triggered by:
  - `useEffect([A])` when A (the **selected city**) is non-null.
  - An image click when not loading.
  - After a submit error `err_captcha_invalid` or a message matching `/captcha/i`.

User language change in the header (L11 `Ij` → `dS(s, {userInitiated:true})`): no API call. It resets city, reasons, captcha and errors; country and mission are kept (L29).

### 12h. String lookup (L11), which determines the language_strings contract

- `Ku(code, lang)` returns the **first** row in `K.language_strings` with `string_code === code` and `lower(row.language_code)` in the alias set `qj(lang)`.
  - `qj` = `{lang, lower(lang)}`, plus `th` if `tn`, plus `zh-CN`/`zh-cn`/`zh_cn` if `zh-cn`/`zh_cn`/`zh`.
- `Ce(code, vars)`:
  - Tries `Ku(code, selected||"en")`, then `Ku(code, "en")`, then falls back to the code itself.
  - Replaces each `{k}` with `vars[k]`.

### 12i. Access-denied / session-expired routing and keep-alive `B4` (L29)

- Listeners for `sessionExpired` and `accessDenied` set `K.session_id`, `K.session_token`, `K.encrypt_key` to null, then navigate with replace to `/session-expired` or `/access-denied`, unless already on that route.
- Keep-alive effect, deps `[n.pathname]`:
  - If the pathname is `/session-expired`, `/access-denied` or `/success`, or `!K.session_id`, register nothing.
  - Otherwise add capture-phase window listeners for `["click","keydown","change","focusin"]`. Each event runs `clearTimeout`, then `setTimeout(u, 400)`.
  - `u` runs only if `K.session_id` is set and the in-flight flag `o.current` is clear. It sets the flag, awaits `SL()`, and clears the flag in `finally`. The IamLive result is handled only through `oc`'s events.
- **Static finding (GAP-FND-5): on a normal first load the keep-alive may never be attached.**
  - `B4` mounts as a sibling of the routes (L29 `V4`), so its effect runs while `K.session_id` is still null; bootstrap is async.
  - The effect re-runs only when the pathname changes, and bootstrap navigates to the same pathname with `search:""`.
  - If confirmed at runtime, IamLive is effectively not called in the normal flow. The summary's "activity-driven keep-alive" claim should be qualified.

---

## Gaps

| ID | Gap |
|---|---|
| GAP-FND-1 | Server PHP version. It decides JSON number vs string for DB columns (pdo_mysql emulated prepares return native ints/floats from 8.1). It also decides `trim(array)` behaviour (TypeError escapes the `catch (Exception)` blocks → 500) and the exact strtolower/filter_var semantics. The reason given for closing GAP-009 does not cover this. |
| GAP-FND-2 | Column collations for `mission_country_map.referer_url`/codes, `language_master.language_code`, `tracking_link_map.language_code`, `form_sessions` (GAP-005). They govern LIKE/`=`/ORDER BY case and trailing-space behaviour. Mitigation: keep the SQL verbatim. |
| GAP-FND-3 | Unordered queries: mission_country_map LIKE/fallback/domain-only, language_strings, pii_language_script, allowed_networks. Row order picks `maps[0]` (partner/skill), the unique-map order and the client's first-match string. |
| GAP-FND-4 | form_sessions/error_log schema: DATETIME vs TIMESTAMP and precision of created_on/expires_on; column lengths for message, ip_address, user_agent; SQL strict mode (truncate vs error); unique key on session_id. |
| GAP-FND-5 | Runtime confirmation of whether the B4 keep-alive listeners are ever registered (§12i). |
| GAP-FND-6 | SAPI/proxy facts: whether CONTENT_LENGTH/HTTP_TRANSFER_ENCODING are populated, the HTTPS server variable, the HTTP code and body on uncaught errors (connection failure, allowed_networks failure, TypeErrors), and whether the proxy rewrites Host (this affects the is_from `uat.` bypass, which trusts HTTP_HOST). |
| GAP-FND-7 | Exact private/reserved IP range lists for the deployed PHP version. |
| GAP-FND-8 | monofont.ttf licence/redistribution, and an acceptable captcha visual-parity criterion. JPEG output is not byte-reproducible. |
| GAP-FND-9 | Captcha uses mt_rand (not a CSPRNG). Using a CSPRNG in the target is unobservable but differs from source: orchestrator to decide whether it needs a CHG. |
| GAP-FND-10 | json_encode failure (invalid UTF-8) yields an empty body, or a sealed empty plaintext. The target must define equivalent behaviour or record a CHG. |

## Acceptance-scenario inputs (synthetic)

- **FND-A3b**: Origin absent, `Referer: https://ALLOWED.example:8443/x`, with an allowed_networks row `https://allowed.example/`. Expected: allowed.
- **FND-A3c**: `Origin: https://uat.mioot.com/` (trailing slash). Expected: 403 origin JSON.
- **FND-A4b**: POST with Content-Type `application/json; charset=utf-8`. Expected: passes. A leading space or `text/plain`: 415 with the exact escaped body.
- **FND-A6b**: valid envelope with `data: null`. Expected: sealed `{status:0, message:"Invalid Payload"}` plus log `decrypt` / `Invalid payload.`.
- **FND-A6c**: session_id with surrounding spaces. Expected: accepted (it is trimmed).
- **FND-A6d**: encrypt_key stored in uppercase hex. Expected: session_expired.
- **FND-A8b**: referrer `https://visa.example/0/en/swe`. Expected: PHP country `''` (the "0" segment is skipped), JS country `"0"`.
- **FND-A8c**: payload `country_code` set but `mission_code` empty. Expected: both codes are re-derived from the referrer.
- **FND-A8d**: LIKE matches rows, but none with the payload `mission_code`. Expected: all LIKE rows are kept.
- **FND-A8e**: referrer `https://www.partner.example/` matching a Sweden row with referer_url `https://partner.example/a/b`. Expected: matched via the domain-only path.
- **FND-A8f**: two duplicate country:mission rows with different partner_id. Expected: the position of the first and the values of the last.
- **FND-A9b**: tracking_link_map lacks `active_status`. Expected: the `status = 1` fallback is used. Both queries failing: `language_links: []`, no log.
- **FND-A11b**: `is_from: "1abc"` from a non-allow-listed IP on a non-UAT host. Expected: denied.
- **FND-A14**: getCaptcha when the form_sessions UPDATE matches 0 rows. Expected: still `status:1` (the `!$updated` branch is unreachable).
