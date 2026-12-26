# Todo REST API

A small learning project demonstrating CRUD endpoints with Express and JSON-file persistence. The browser UI uses the same REST API; it is not a separate in-memory list.

## Demo

![Todo demo](docs/screenshots/todo-demo.png)

Screenshot captured from the running local app using sample tasks.

## Run locally

Node.js 22 or newer.

```bash
npm ci
npm start
```

Open http://127.0.0.1:3000. The server listens on loopback only. On first run, the original `data.json` provides the example tasks; writes go to ignored `data.local.json`, leaving the seed unchanged. To use a separate file, set `TODO_DB_FILE` before starting. `PORT` defaults to 3000.

## REST endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/todos` | List tasks |
| POST | `/api/v1/todos` | Create a task (title) |
| PUT | `/api/v1/todos/:id` | Update title or completed |
| DELETE | `/api/v1/todos/:id` | Delete a task |

For example, send JSON requests with PowerShell:

```powershell
$base = 'http://127.0.0.1:3000/api/v1/todos'
$task = Invoke-RestMethod $base -Method Post -ContentType 'application/json' -Body '{"title":"Study REST APIs"}'
Invoke-RestMethod "$base/$($task.id)" -Method Put -ContentType 'application/json' -Body '{"completed":true}'
Invoke-RestMethod $base
Invoke-RestMethod "$base/$($task.id)" -Method Delete
```

## Implementation

- Express request validation and HTTP status handling.
- JSON storage with serialized writes and atomic replacement within a single process.
- Browser UI for creating, editing, completing and deleting tasks.
- Automated endpoint integration tests (temporary isolated storage).

```bash
npm test
```

Browser smoke test on Windows also verified creating, editing, completing, reloading and deleting a task.

## Limitations

This is an educational single-process local application, not a production service. It has no authentication, multi-user support, database transactions across processes, or remote deployment security. Use a database and proper authentication for a multi-user service.
