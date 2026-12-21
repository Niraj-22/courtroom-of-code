# Courtroom of Code: design notes

Paste code, and three AI characters put it on trial: a Prosecutor who charges it, a Defence Attorney who
argues for it, and a Judge who rules and orders a fix. Built as a portfolio project, on free tiers only.

## What it has to get right

- **Charges are about real code.** Every charge must cite a line that exists and is not blank, and quote it. A
  charge that doesn't is dropped before anyone sees it.
- **Fixes can't break the file.** The Judge writes line edits, not a diff. Code applies them, only near guilty
  lines, only without overlap, and for Python it compiles the result and discards a patch that doesn't parse.
  The diff the visitor sees is computed by code, never by the model.
- **The verdict is decided by code.** It follows from the rulings and from whether a valid patch survived.
- **Nothing about a trial is stored until its visitor shares it.** The server signs each finished trial with a
  secret. Sharing sends it back; a verdict that wasn't produced here can't be shared.
- **It fits the free plan.** About 2.5K tokens a case, because the defender and judge only see the lines the
  prosecutor cited, plus a few around them. Limits: 4 cases per visitor an hour, 30 a day, 2 a minute.

## Pieces

```
backend/
  app/code.py        validates and numbers the pasted code; builds the windows the other speakers see
  app/prompts.py     the three characters
  app/trial.py       runs the trial and yields events as each speech is ready
  app/grounding.py   the checks: lines, quotes, answers, rulings, patch edits, verdict
  app/signing.py     signs and verifies a finished trial
  app/limits.py      rate limits in Postgres, because serverless instances share no memory
  app/share.py       the public case page and its link-preview image
  main.py            the streaming API
frontend/            the courtroom
evals/               the real model against fixed cases
```

## Decisions

- **Streaming in one request.** The spec had a POST then a GET stream. On serverless a second request can't find
  the first one's work, so `POST /api/trials` runs the trial and streams it back as server-sent events.
- **The case page is rendered by the backend**, not the app, so link previews and scripts-off readers get the
  whole case file.
- **Look:** "night court": graphite, with one colour per speaker (red, teal, brass) that also marks the lines each
  one cites. Deliberately unlike Roast My Resume.
- **Voices:** optional browser speech with three pitch and speed profiles, off by default.

The contract between frontend and backend is [api.md](api.md).
