# Settings

The [README](README.md#run-it-locally) has the steps to run PrepNinja. This page lists every setting.

## Backend

Copy `backend/.env.example` to `backend/.env`. Only the first one is required.

| Variable | What it does | Without it |
|---|---|---|
| `NVIDIA_API_KEY` | Questions, scoring, resume checks. Free from [build.nvidia.com](https://build.nvidia.com) | AI features answer with an error |
| `NVIDIA_MODEL` | Which Nemotron model to use | `nvidia/nemotron-3-ultra-550b-a55b` |
| `NVIDIA_BACKUP_MODELS` | Models to try, in order, when the main one is down | Nemotron 3.5 Super VL, then Lightning |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Keeps the recorded answers | Only transcripts and scores are kept |
| `DEEPGRAM_API_KEY` | Speech to text | Nemotron transcribes, or Gemini if `GEMINI_API_KEY` is set |
| `MURF_API_KEY` | Recorded interviewer voice | The browser's own voice |
| `JUDGE0_URL`, `JUDGE0_KEY` | Your own Judge0 server, or Judge0 on RapidAPI | The public `ce.judge0.com`, then `wandbox.org` when it is down |
| `ADMIN_TOKEN` | Lets you read every recorded attempt at `/api/admin/attempts`, sent as the `x-admin-token` header | Nobody can read that list |
| `SCORING_MODE` | `tuned`, `paper` or `bkt` | `tuned` |
| `SUPABASE_URL`, `SUPABASE_KEY` | Stores attempts and profiles in a Supabase table named `pn_rows` | JSON files in `backend/` |
| `FIREBASE_SERVICE_ACCOUNT` | Stores engine profiles in Firestore. A JSON string or a file path | Supabase or JSON files |
| `PORT` | Backend port | `8080` |

## Frontend

| Variable | What it does | Without it |
|---|---|---|
| `VITE_API_URL` | Backend address, in `frontend/.env` | `http://localhost:8080` |

No API key belongs in the frontend. Every key stays on the backend.

## If something doesn't work

- **"AI is not configured on the server":** `NVIDIA_API_KEY` is missing from `backend/.env`. Add it and restart the backend.
- **The page can't reach the API:** check that the backend is running on the address in `VITE_API_URL`.
- **Code doesn't run:** open `/api/health/runner` on the backend. It runs a tiny program and shows the reason when that fails.
- **No camera or microphone:** browsers allow them only on `localhost` or over HTTPS.

`.env` files are in `.gitignore`. Never commit one.
