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
