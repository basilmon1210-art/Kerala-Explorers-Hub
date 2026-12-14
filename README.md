# Kerala Explorers Hub

**Start with [release hardening](docs/HARDENING.md)** for the incremental migration, Worker schedule, access checklist and seed safeguards. Review [test results](docs/TESTING.md) before making changes.

This release continues the attached Next.js project with a Firestore catalogue and Supabase messaging. The Cloudflare service remains `kerala-explorers-hub`. No production changes are included in the archive.

**Start with messaging disabled.** Setting Supabase credentials cannot move the rest of the site. Enabling messaging requires an explicit server setting. The disabled state shows a maintenance notice and does not write new chats to Firestore.

1. Review [configuration and deployment](docs/DEPLOYMENT.md) and merge the Firestore rules and indexes with your current production definitions.
2. Follow the [chat cutover runbook](docs/CHAT-MIGRATION.md). Use a separate, empty Supabase project for chat. Do not apply the superseded full migration.
3. Review [security and recovery](docs/SECURITY.md), the [changelog](docs/CHANGELOG.md) and [test evidence](docs/TESTING.md).

Use Node 24 and npm. Copy `.env.example` to `.env.local`, fill it with development settings, then run `npm ci` and `npm run dev`. Keep credentials outside source control. Never run the catalogue seeder against your populated project. The included seed is only for empty test environments.
