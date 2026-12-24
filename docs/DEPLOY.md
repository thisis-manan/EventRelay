# Deploy EventRelay (Render + MongoDB Atlas)

EventRelay needs **MongoDB**, an **API** process, and a **worker** process. The included `Dockerfile` runs API + worker in one container and serves the built dashboard from the API.

## 1. MongoDB Atlas (free tier)

1. Create a cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas).
2. Database Access: create a user with read/write on the database.
3. Network Access: allow `0.0.0.0/0` (or Render’s egress IPs if you restrict later).
4. Connect → Drivers → copy the URI, e.g. `mongodb+srv://USER:PASS@cluster....mongodb.net/eventrelay?retryWrites=true&w=majority`.

## 2. Render

1. Push this repo to GitHub (already done if you use `thisis-manan/EventRelay`).
2. [Render Dashboard](https://dashboard.render.com/) → **New** → **Blueprint** → connect the repo (uses `render.yaml`).
3. Set **`MONGO_URI`** when prompted.
4. After the first deploy, note the service URL, e.g. `https://eventrelay-xxxx.onrender.com`.
5. In the service **Environment**, set:
   - `CLIENT_ORIGIN` = that URL (no trailing slash)
   - `PUBLIC_BASE_URL` = same URL
6. **Manual Deploy** once to pick up `CLIENT_ORIGIN` / `PUBLIC_BASE_URL`.

Health: `GET /livez` and `GET /readyz` (Mongo must be reachable for `readyz`).

## 3. Smoke test

1. Open the Render URL → register.
2. **Endpoints** → demo **Success** → **Test endpoint**.
3. **Overview** → delivery should reach **succeeded**.

Demo receivers use `PUBLIC_BASE_URL`, e.g. `https://your-app.onrender.com/demo/receiver/success/<endpointId>`.

## Local Docker (optional)

```bash
cp .env.example .env   # set MONGO_URI to Atlas or host.docker.internal if needed
docker build -t eventrelay .
docker run --env-file .env -p 4000:4000 eventrelay
```

Open http://localhost:4000 (dashboard and API same origin).