# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

## Database-backed authentication

Set `DATABASE_URL` (or `NEON_CONNECTION_STRING`) in the project-root `.env` file.
For development, apply the schema with `python3 database/init_neon.py`; it can
also seed sample data when the legacy `users` table is empty. For a live database,
review and apply `database/schema.sql` as a migration instead of blindly running
the seed script. Start the API with `python3 server/email_server.py`; the Vite
development server proxies `/api` requests to it on port 8001.

Authentication uses the `students`, `companies`, and `admins` tables. Accounts
stored only in the legacy `users` table must be migrated to their role table
before they can sign in. Existing plaintext passwords are upgraded on successful
login; legacy bcrypt hashes require a password reset because the backend uses
Python's standard library only.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
