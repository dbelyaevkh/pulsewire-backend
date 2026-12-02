# Pulsewire Backend

Pulsewire is a backend application built with NestJS.

## Requirements

- Node.js 22.23.4 (see [`.nvmrc`](.nvmrc))
- npm
- Docker Engine 20.10 or later, or Docker Desktop

## Local Development

### PostgreSQL

With Docker running, create the local PostgreSQL container once. Replace `YOUR_PASSWORD` with a local development password.

```sh
docker run -d \
    --name pulsewire-postgres \
    -e POSTGRES_DB=pulsewire \
    -e POSTGRES_USER=pulsewire_app \
    -e POSTGRES_PASSWORD='YOUR_PASSWORD' \
    -p 127.0.0.1:15432:5432 \
    -v pulsewire-postgres-data:/var/lib/postgresql/data \
    postgres:17
```

If the container already exists but is stopped, start it with `docker start pulsewire-postgres` or from Docker Desktop.

Verify that PostgreSQL is ready to accept connections:

```sh
docker exec pulsewire-postgres pg_isready \
    -U pulsewire_app \
    -d pulsewire
```

To stop and remove the container:

```sh
docker stop pulsewire-postgres
docker rm pulsewire-postgres
```

To also remove the local PostgreSQL data and start with a clean database:

```sh
docker volume rm pulsewire-postgres-data
```

Removing the volume permanently deletes all data stored in the local PostgreSQL database.

### MongoDB

With Docker running, create the local MongoDB container once. Replace `YOUR_PASSWORD` with a local development password.

```sh
docker run -d \
    --name pulsewire-mongo \
    -p 127.0.0.1:27017:27017 \
    -e MONGO_INITDB_ROOT_USERNAME=pulsewire \
    -e MONGO_INITDB_ROOT_PASSWORD='YOUR_PASSWORD' \
    -v pulsewire-mongo-data:/data/db \
    mongo:8
```

If the container already exists but is stopped, start it with `docker start pulsewire-mongo` or from Docker Desktop.

Verify that MongoDB is ready to accept connections:

```sh
docker exec pulsewire-mongo mongosh \
    --username pulsewire \
    --password 'YOUR_PASSWORD' \
    --authenticationDatabase admin \
    --eval 'db.runCommand({ ping: 1 })'
```

The command succeeds when its output contains `ok: 1`.

Use the following DSN to connect the application to the local MongoDB container:

```dotenv
MONGO_DSN=mongodb://pulsewire:YOUR_PASSWORD@127.0.0.1:27017/pulsewire?authSource=admin
```

The database name is `pulsewire`. The `authSource=admin` parameter is required because the root user created by the MongoDB image is stored in the `admin` database. Percent-encode reserved URL characters in the password, such as `@` as `%40` and `#` as `%23`.

To stop and remove the container:

```sh
docker stop pulsewire-mongo
docker rm pulsewire-mongo
```

To also remove the local MongoDB data and start with a clean database:

```sh
docker volume rm pulsewire-mongo-data
```

Removing the volume permanently deletes all data stored in the local MongoDB database. MongoDB migrations and seed data are not configured yet.

### Start the application

From the repository root, install dependencies and create a local environment file:

```sh
npm ci
cp -n .env.example .env
```

Edit `.env` and replace `YOUR_PASSWORD` in `POSTGRES_DSN` and `MONGO_DSN` with the corresponding container passwords. Percent-encode reserved URL characters in the passwords, such as `@` as `%40` and `#` as `%23`.

Generate a local JWT signing secret and paste the 64-character output into `JWT_ACCESS_SECRET` in `.env`. Keep the example values for `JWT_ACCESS_ISSUER`, `JWT_ACCESS_AUDIENCE`, and `JWT_ACCESS_TTL_SECONDS` for local development.

```sh
openssl rand -hex 32
```

Apply the [PostgreSQL migrations](#postgresql-migrations) before starting the development server.

```sh
npm run start:dev
```

Alternatively, build the application and override selected `.env` settings with command-line arguments:

```sh
npm run build && node dist/main.js --host=127.0.0.1 --port=4000 --app-name=pulsewire-backend --postgres-dsn=postgresql://pulsewire_app:YOUR_PASSWORD@127.0.0.1:15432/pulsewire --mongo-dsn='mongodb://pulsewire:YOUR_PASSWORD@127.0.0.1:27017/pulsewire?authSource=admin'
```

With the settings from `.env.example`, the server listens at <http://127.0.0.1:3000>. The CLI example uses port `4000`.

### API documentation

After starting the application, open [Swagger UI](http://127.0.0.1:3000/swagger) or download the [OpenAPI JSON](http://127.0.0.1:3000/swagger/openapi.json).
See [WebSocket API](#websocket-api) for the realtime connection and event contracts.

### Postman

1. Open the Pulsewire API collection in Postman. Its YAML files are in
   [`postman/PulsewireAPI/`](postman/PulsewireAPI/).
2. Select the **local development** environment. It sets `baseUrl` to
   `http://127.0.0.1:3000`.
3. With the application running, send `GET {{baseUrl}}/health` to check the
   database connections.
4. Send `POST {{baseUrl}}/auth/register` with the sample JSON body. Use an
   unused email for each successful registration (`201 Created`). Reusing an
   email returns `409 Conflict`.
5. Send **Auth → auth/login** with the same credentials. The request saves
   the access token to the active environment.
6. Send **Chat → chat/participants**. The request sends the saved access token
   as a Bearer token. A request without a valid access token returns `401 Unauthorized`.

To target a different server or port, set `baseUrl` in the selected environment
without a trailing slash. Keep tokens and passwords out of committed exports.

### WebSocket API

1. Send `POST /auth/login` to obtain an access token.
2. Connect to `ws://127.0.0.1:3000` with the default local settings. In Postman,
   open the [Realtime Chat Websocket collection](postman/postman/collections/Realtime%20Chat%20Websocket/)
   and connect using **Realtime Chat Gateway**. Update `wsBaseUrl` in the
   active environment if the host or port changes.
3. Send the following JSON frame. In Postman, the saved frame uses
   `{{accessToken}}` from the active environment.

```json
{"event":"auth","data":{"token":"<accessToken>"}}
```

A successful response contains the authenticated user ID and the JWT expiration
as a Unix timestamp in seconds.

```json
{"event":"auth.ok","data":{"userId":"550e8400-e29b-41d4-a716-446655440000","expiresAt":1796212800}}
```

After `POST /auth/refresh`, send another `auth` frame with the new access token
on the same connection. The token must belong to the same user.

Errors use the following frame format.

```json
{"event":"error","data":{"code":"INVALID_ACCESS_TOKEN"}}
```

| Code | Meaning |
| --- | --- |
| `VALIDATION_ERROR` | The `auth` payload fails validation, for example when `token` is empty. |
| `INVALID_ACCESS_TOKEN` | The access token is invalid or expired. |
| `USER_MISMATCH` | The access token belongs to a different user than the one already authenticated on this connection. |
| `INTERNAL_SERVER_ERROR` | An unexpected error occurred while processing the event. |

### Chat participants

`GET /chat/participants` returns `id` and `email` for users with a recorded
chat join and excludes the authenticated caller. A successful response has
an empty `data` array when there are no other participants.

Registration leaves `chat_joined_at` unset. Recording the first join from
WebSocket and reporting the current online status are planned. To exercise a
non-empty response now, set `chat_joined_at` on a second test user in local
PostgreSQL after applying the migrations.

### PostgreSQL migrations

The migration command reads `POSTGRES_DSN` from the environment or `.env`. Run the following commands from the repository root to apply pending migrations. `CreateUsers` creates the `users` table and its unique email constraint. `UsersAddChatJoinedAt` adds the nullable `chat_joined_at` column.

```sh
npm run build
npm exec -- typeorm migration:run -d dist/database/postgres/data-source.js
```

### Run tests

The [Vitest](https://vitest.dev) configuration defines `unit` and `integration` projects.

Run unit tests without a database:

```sh
npm test -- --project unit
```

Run unit tests in watch mode:

```sh
npm run test:watch -- --project unit
```

Run a specific test file:

```sh
npm test -- --project unit src/config/app.config.spec.ts
```

#### PostgreSQL integration tests

Create a dedicated role and database once in the local PostgreSQL container. Enter a test database password when prompted.

```sh
docker exec -it pulsewire-postgres createuser -U pulsewire_app --pwprompt pulsewire_test_app
docker exec pulsewire-postgres createdb -U pulsewire_app --owner=pulsewire_test_app pulsewire_test
cp -n .env.test.example .env.test
```

In `.env.test`, set `POSTGRES_DSN` to the connection string for `pulsewire_test`. Replace `YOUR_PASSWORD` with the test role password and percent-encode reserved URL characters. Keep the example `MONGO_DSN` for configuration validation. The integration tests only connect to PostgreSQL.

Generate a test secret and paste the 64-character output into `JWT_ACCESS_SECRET` in `.env.test`.

```sh
openssl rand -hex 32
```

Vitest applies pending PostgreSQL migrations to the test database during integration setup.

```sh
npm test -- --project integration
```

With the test database configured, run both projects with `npm test` or generate a combined coverage report:

```sh
npm run test:cov
```

Before submitting changes, also run:

```sh
npm run lint
npm run build
```
