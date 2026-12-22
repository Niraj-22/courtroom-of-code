# API contract

The frontend and the backend are built in parallel against this file. Change it first, then the code.

All paths are relative to the site. In development Vite proxies `/api` and `/c/` to the backend on port 8001.

## `POST /api/trials`: put code on trial (streamed)

Request, JSON: `{ "code": string, "language": string }`. `language` is one of
`python, javascript, typescript, java, go, rust, c, cpp, csharp, php, ruby, sql, other`.

**Before the stream starts**, problems come back as ordinary JSON with a status code:

```json
{ "error": { "code": "too_long", "message": "That's over 150 lines. Paste the part you want judged." } }
```

| status | code | when | extra |
|---|---|---|---|
| 422 | `empty`, `binary`, `too_long`, `too_big`, `bad_request` | the code can't be tried | |
| 429 | `visitor_limit` | this visitor has had their cases for the hour | |
| 429 | `site_limit` | the day's cases are used up | |
| 429 | `court_busy` | too many cases in the last minute | `"retry_after": 23` (seconds), also a `Retry-After` header |
| 503 | `unavailable` | the database is down | |

Limits: 150 lines, 8,000 characters.

**Once it starts**, the response is `200 text/event-stream`. Read it with `fetch` and a stream reader
(`EventSource` can't POST). Each event is `event: <name>\ndata: <one line of JSON>\n\n`. A
`: keep-alive` comment line may appear between events and is to be ignored.

Events arrive in this order, each only when ready (the first usually takes 1 to 3 seconds):

### `charges`
```json
{
  "opening": "Members of the jury, behold this query.",
  "charges": [
    { "number": 1, "line": 14, "quote": "SELECT id, email FROM users", "issue": "User input is concatenated into SQL.", "severity": "high" }
  ]
}
```
`language` is what the court judged the code as. It differs from the request's `language` when the code is clearly written in another language (JavaScript pasted under Python); the prosecutor mentions it in the opening, and the page should show and highlight this language.
`line` is 1-based and always a real, non-blank line of the pasted code. `severity` is `low | medium | high`.
There can be 0 to 4 charges. With 0, no `defence` event follows: a `verdict` comes straight after.

### `defence`
```json
{
  "opening": "My client built a search box.",
  "answers": [ { "charge": 1, "argument": "It is an internal tool.", "concede": false } ]
}
```
One answer per charge, in order. `concede: true` means the defence admits the charge.

### `verdict`
```json
{
  "summary": "Guilty. Parameterise it.",
  "verdict": "guilty_with_fixes",
  "rulings": [ { "charge": 1, "guilty": true, "severity": "high", "reason": "User input reaches the query." } ],
  "edits": [ { "start_line": 14, "end_line": 14, "replacement": "    cur = ..." } ],
  "patched_code": "the whole file after the fixes, or null",
  "diff": "a unified diff of original against patched, or null"
}
```
`verdict` is `not_guilty | guilty | guilty_with_fixes`. `rulings` is empty for a trial with no charges.
`patched_code` and `diff` are `null` unless the verdict is `guilty_with_fixes`.
`edits` are the changes that were applied, by original line number.

### `done`
```json
{ "token": "2026-12-19.9f2c..." }
```
Sent last, after `verdict`. The token proves the server produced this trial. It is needed to share it.

### `error`
```json
{ "code": "busy", "message": "The court is fully booked right now. Try again in a minute." }
```
Ends the stream. `code` is `busy | ai_unavailable | bad_output`. Anything already received (for example the
charges) is still valid and can stay on screen.

## `POST /api/cases`: share a finished trial

Request, JSON: everything the stream produced, plus the token.

```json
{ "code": "...", "language": "python", "charges": { }, "defence": { }, "verdict": { }, "token": "2026-12-19.9f2c..." }
```
`charges`, `defence` and `verdict` are the `data` objects of those events, unchanged. `defence` is `null`
when there were no charges.

Response `200`: `{ "id": "uuid", "url": "https://site/c/uuid" }`.

| status | code | when |
|---|---|---|
| 403 | `bad_token` | the token doesn't match, or is more than 2 days old |
| 422 | `bad_request` | the body isn't a trial |
| 429 | `site_limit` | too many shares in the day |

Nothing is stored until this is called. Sharing is permanent.

## `GET /c/{id}`: the public case file (HTML)

Rendered by the backend, not the frontend. It is a complete read-only page (code, charges, defence,
verdict, diff) with link-preview tags, and works with scripts off. A dead link is a 404 page.
`GET /api/og/{id}.png` is its 1200x630 preview image.

## `GET /api/health`, `GET /api/ready`

`/api/ready` returns `{ "ai_key": bool, "signing_secret": bool, "visitor_ip": bool, "assets": bool, "database": bool }`,
status 200 if all are true, otherwise 503.
