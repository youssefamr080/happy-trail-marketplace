<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Certificate views must use security-invoker permissions, team directory execution must exclude anonymous callers, and passkey challenges must be service-only; this prevents bypassing the application's access rules.
- Stock quantity changes only through `stock_movements` inserts; a DB trigger updates `parts.quantity` and blocks over-issuing — keeps the ledger and balance consistent.
- New parts with an opening balance are created atomically via `create_part_with_opening_balance` so a failed opening movement never leaves an orphan part at zero.
- Receiving a purchase order is a DB trigger that inserts a receive movement — never add stock from client code separately.
- Sales invoices deduct stock through the `create_sale_invoice` SQL function (one `issue` movement per line); never write `parts.quantity` or `sale_invoice_lines` from client code, and never trust client totals — the function recomputes them.
- Stock/certificate status is derived in SQL views (`parts_view`, `certificates_view`), not stored — always current, no cron needed; `src/lib/alerts.ts` mirrors the rules for UI and tests.
- Roles live in `user_roles` (admin / storekeeper / viewer) checked by `has_role` / `can_manage_stock` / `is_team_member` in RLS; new accounts always start as viewer (no automatic first-user admin bootstrap), profiles are self-or-admin, and app_settings are admin-only.
- The permanent owner admin is locked in `app_settings.owner_user_id` with DB triggers (`trg_protect_owner_setting`, `trg_protect_owner_role`) and server checks blocking deletion, role changes, or password resets by other admins.
- Fingerprint / Face ID login uses WebAuthn Passkeys verified with Web Crypto (`src/lib/webauthn.server.ts`, `passkey_credentials`, `passkey_challenges`) and exchanges a verified assertion for a one-time Supabase Auth session via `verifyOtp`.
- Consume passkey challenges with a single filtered DELETE RETURNING and compare-and-swap credential counters before issuing sessions; concurrent requests must not replay one assertion.
- Files go to the private `attachments` bucket under `parts/` or `certificates/`, opened via signed URLs.
- UI is RTL Arabic: use logical spacing utilities (`ps-`, `pe-`, `start-`, `end-`, `text-start`) rather than left/right.
