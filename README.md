# PrepNinja

Mock interviews, coding rounds and resume checks in one place. An AI interviewer asks role-specific questions, scores your spoken answers, and turns every coding attempt into a study plan.

**Live:** [prepninja-tawny.vercel.app](https://prepninja-tawny.vercel.app) · **API:** [prepninja-api.vercel.app](https://prepninja-api.vercel.app)

![PrepNinja home page](.github/assets/screenshot.jpg)

## What it does

**Behavioural interviews.** NVIDIA Nemotron plays an interviewer at the company you name and asks behavioural, HR or case questions. You get 30 seconds to think and up to two minutes to answer. Only the sound is sent. It is transcribed and scored out of 50: fluency, correctness, grammar, stammering and content, 10 points each.

**Coding rounds.** Nemotron writes a problem for the topic you pick. Its test cases are kept only if the model's own solution passes them in the sandbox. You write code in a Monaco editor and run it on [Judge0](https://judge0.com), in Python, Java or C++. [Wandbox](https://wandbox.org) takes over when Judge0 is down.

**Attention check.** Both rounds note when you leave the tab, and the coding round notes when you leave full screen. With the camera on, a face model in your browser notes when you look away. The picture is never recorded or sent.

**Resume check.** Upload a PDF, DOCX or DOC, with an optional role and job description. Nemotron rates five things and the server adds up the 100 points, so the weights are fixed:

| Keyword coverage | Sections | Formatting | Measured results | Action verbs |
|---|---|---|---|---|
| 35 | 20 | 20 | 15 | 10 |

You also get the keywords you're missing and rewrite tips.

**Study plan.** Every coding attempt updates a score for its topic from accuracy, speed and how recent it was. The scores feed a readiness index weighted for your target company (52 companies, built from public company-tagged problems) and a weekly roadmap that respects which topics come first. The progress page shows the roadmap, streaks and mastery badges, and lets you delete your data.

## How it fits together

```mermaid
flowchart LR
  UI["React app"] --> API["Express API"]
  API --> N["NVIDIA Nemotron<br/>questions, scoring, resume"]
  API --> J["Judge0, or Wandbox<br/>run code"]
  API --> D["Deepgram or Nemotron<br/>speech to text"]
  API --> E["Scoring engine<br/>topic scores, roadmap"]
  E --> S["JSON files, Supabase<br/>or Firestore"]
  API --> C["Cloudinary<br/>recordings, optional"]
```

| Part | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite 7, Tailwind CSS 4, shadcn/ui, Monaco Editor, GSAP, MediaPipe |
| Backend | Node 20+, Express 5 |
| AI | NVIDIA Nemotron, through its OpenAI-compatible API |

## Run it locally

You need Node 20.19+ or 22.12+ and a free [NVIDIA API key](https://build.nvidia.com). Everything else is optional.

**1. Backend**, on port 8080:

```bash
git clone https://github.com/Swastikkkkk/PrepNinja.git
cd PrepNinja/backend
npm install
cp .env.example .env      # then set NVIDIA_API_KEY
npm start
```

**2. Frontend**, in a second terminal, on port 5173:

```bash
cd PrepNinja/frontend
npm install
npm run dev
```

Open `http://localhost:5173` and allow the camera and microphone.

**What works with only the NVIDIA key:** questions, transcription, scoring, coding rounds on the public Judge0 and Wandbox servers, resume checks and the study plan, with data in local JSON files. Add Cloudinary to keep the recordings, Deepgram for faster transcription, or Murf for a recorded interviewer voice. [SETUP.md](SETUP.md) lists every setting.

**Tests** for the scoring engine need no install and no keys:

```bash
cd backend && npm test
```

## Research

The scoring engine is backed by experiments you can rerun, in [`research/`](research):

| Folder | What it holds |
|---|---|
| [`benchmark/`](research/benchmark) | The topic score against PFA, BKT and DKT on ASSISTments 2017, 5 folds, split by learner |
| [`company_weights/`](research/company_weights) | How the topic weights for each company are built |
| [`llm/`](research/llm) | How reliable the generated tests and resume scores are, with raw results. First run on Gemini, before the move to Nemotron |
| [`latency/`](research/latency) | Load test of the scoring engine |
| [`study_analysis/`](research/study_analysis) | Scripts and templates for a user study |

The engine can score in three ways, set with `SCORING_MODE`: `tuned` (the default, weights picked by the benchmark), `paper` (the original hand-set weights) or `bkt` (Bayesian Knowledge Tracing).

## Layout

```
frontend/src/
  pages/Home.tsx          /               landing page
  pages/Interview.tsx     /interview      spoken interview
  pages/Results.tsx       /results        your past answers and scores
  pages/CodingSetup.tsx   /coding         pick a topic, language and time
  pages/Coding.tsx        /coding/round   coding round
  pages/Resume.tsx        /resume         resume check
  pages/Progress.tsx      /progress       study plan and topic scores
  lib/face.ts                             the face check, in the browser
  lib/config.ts                           where the API lives
backend/
  server.js             the API: questions, answers, voice, and everything below
  info.js               coding round routes
  problems.js           tidies problems and checks their tests
  runner.js             runs code on Judge0, or Wandbox
  resume-check.js       resume check
  engine/               topic scores, roadmap, company weights, tests
  llm.js                Nemotron client
  db.js                 Supabase or JSON storage
research/               experiments behind the scoring engine
```
