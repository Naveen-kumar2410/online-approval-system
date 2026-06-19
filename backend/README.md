# RequestHub Backend

Node.js + Express API for the existing React frontend. The frontend already points to `http://localhost:8080`, so this server uses port `8080` by default.

## Setup

1. Create a Supabase project.
2. Run `sql/schema.sql` in the Supabase SQL editor.
3. Copy `.env.example` to `.env` and fill in:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET`
4. Install and run:

```bash
npm install
npm run dev
```

## Important Endpoints

- `POST /auth/login` with `{ email, password }`
- `GET /auth/me`
- `GET /users`
- `POST /users`
- `PUT /users/:id`
- `DELETE /users/:id`
- `GET /workflows`
- `POST /workflows`
- `PUT /workflows/:id`
- `DELETE /workflows/:id`
- `GET /user/requests`
- `POST /user/requests`
- `GET /user/requests/:id/workflow`
- `GET /approvals/my?status=ALL`
- `GET /approvals/requests`
- `POST /approvals/requests/:id/decision`
- `POST /approvals/requests/:id/resubmit`
- `GET /admin/requests`
- `POST /admin/requests/:id/force-decision`

## First Admin User

The frontend registration screen can create any role, including `ADMIN`. For a controlled setup, create your first admin through SQL after registering a normal account:

```sql
update public.users
set role = 'ADMIN'
where email = 'admin@example.com';
```

## Notes

- This backend uses the Supabase service role key, so run it only on the server side.
- The API returns frontend-friendly camelCase DTOs while storing snake_case columns in PostgreSQL.
- The frontend files were not changed.
