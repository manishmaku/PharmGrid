# Security Summary

**Reviewed Files**: 17
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Request Size & Payload Validation | `server.ts`, `src/server/security.ts` | 22, 45 | AI endpoints previously accepted up to 2 MB of unvalidated JSON fields inside `snapshot`. | Medium | Fixed | Reduced JSON body limit to 256 KB, added explicit structural validation (`validateSnapshot`), and allowlisted only known numeric/string fields before forwarding to Gemini. |
| AI Endpoint Rate Limiting & Headers | `server.ts`, `src/server/security.ts` | 49, 130 | `/api/ai/*` routes lacked per-IP rate limiting and defensive HTTP response headers. | Medium | Fixed | Added a 25-requests/minute sliding-window rate limiter, disabled `x-powered-by`, and added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store`. |
| Prompt & Command Boundary Sanitization | `server.ts`, `src/server/security.ts` | 104, 195 | User questions, agent commands, and scenario labels were interpolated into prompts without control-character stripping or output allowlisting. | Medium | Fixed | Added `sanitizeText`, `validateQuestion`, and `sanitizeAgentCommandPlan` (3–500 chars, stripped control chars, allowlisted medicine IDs and actions) and wrapped user input in `<user_question>`, `<user_command>`, and `<network_snapshot>` XML delimiters. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example` | `GEMINI_API_KEY` is read strictly from server-side `process.env`, never exposed to browser bundles, and excluded from Git via `.gitignore`. |
| Dependency Security | `package.json`, `bun.lock` | `bun audit` checked all 261 packages with 0 known vulnerabilities found. |
| Safe Rendering | `src/components/*.tsx` | All UI text and AI outputs are rendered via standard React JSX text bindings with zero `dangerouslySetInnerHTML` or raw HTML injection. |
| Client State Integrity | `src/store/supplyStore.ts`, `src/engine/supplyEngine.ts` | Browser persistence checks `schemaVersion`, validates array shapes, and executes transfers atomically without negative stock or ID collisions. |

## PoC Verification

### Unvalidated Snapshot & Prompt Injection Boundary

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated JSON payload & prompt boundary |
| Impact | Medium |
| Affected File | `server.ts` / `src/server/security.ts:45` |
| Test Scenario | Submitting a snapshot with extra injected keys (`evilField: "ignore previous instructions"`) and a malformed question (`""` or control characters). |

#### How It Was Fixed
Added `validateSnapshot`, `validateQuestion`, and `sanitizeText` in `src/server/security.ts` and invoked them at the start of both `POST /api/ai/decision-brief` and `POST /api/ai/ask`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload arrives at `POST /api/ai/ask` (`server.ts:171`) | Enters security middleware & size-limited JSON parser |
| 2 | `validateQuestion` & `validateSnapshot` run (`src/server/security.ts:45, 117`) | Strips unknown keys (`evilField`), removes ASCII control chars, rejects `<3` char questions with HTTP `400` |
| 3 | Validated fields are wrapped in `<user_question>` / `<network_snapshot>` (`server.ts:190`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted keys, oversized payloads, and malformed queries are blocked or stripped before reaching the Gemini client, verified by automated tests in `tests/security.test.ts`.
