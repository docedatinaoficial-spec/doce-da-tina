<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Application architecture
- Lovable Cloud is the only backend: schema changes go through database migrations, app-internal server logic uses createServerFn, and external callbacks use server routes under src/routes/api/public — because the app runs on Cloud workers and must not mix backends.
- Keep the shared management shell in the root route and each menu section in its own leaf route, so navigation and page metadata remain consistent.
- This first stage is presentation-only: render unavailable metrics as missing data and keep write controls disabled until secure data services exist; never seed or simulate business records.
- Share navigation, empty states and module layouts through management components to keep subsequent module implementation consistent.
- Business tables allow access only to users with the `admin` role in `public.user_roles` (checked via `public.has_role`), never to anon — because the bakery is operated by explicitly authorized accounts only.
- Ingredient/supplier records are never physically deleted once referenced (FKs use ON DELETE RESTRICT); deactivate via `is_active` — to preserve purchase and lot traceability.
- Purchases are stored separately from ingredient registration (`purchases` header + `purchase_items` with price, lot and expiry) — so prices can vary over time.
- `user_roles` is read-only from the app (own row only); role changes happen only through privileged backend access — to prevent privilege escalation.
- Purchase integrity is enforced by DB triggers: `created_by` comes from the session, expiry ≥ purchase date, and `quantity_in_stock_unit` is computed (g↔kg, ml↔litro, no cross-dimension) — so the browser can never supply trusted values.
- Purchases are created only through the `register_purchase` SECURITY DEFINER function (admin check, active supplier/ingredients, all-or-nothing) and are read-only afterwards (no INSERT/UPDATE/DELETE grants on purchases/purchase_items) — to preserve history and stock/cost consistency.
- Each purchase item is a stock lot; stock per ingredient is derived as the sum of `quantity_in_stock_unit` over its items, never stored separately — so no entry is counted twice.
- Products use separate product and recipe editors with browser-safe validation/cost helpers; authenticated client writes rely on existing admin RLS, avoiding unnecessary privileged services.
- Recipe removal updates `recipe_items.is_active`, retaining the unique product/ingredient link for reactivation; current costs include only active links and obtain unit factors and replacement prices from existing database functions.
- Sales descriptions use an authenticated admin-checked server function that reads product/active-recipe facts under existing RLS and calls server-only AI Gateway Responses helpers; generated text is not persisted, so no business records or security policies change.
