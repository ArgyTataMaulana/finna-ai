# FINNA.AI — Smart Finance Assistant

Serverless Progressive Web App (PWA) for personal and freelance financial management, combining natural-language transaction parsing via Groq AI, Google Apps Script & Drive sync, interactive activity heatmaps, goal allocation, and an automated Jest unit test suite.

---

## Features

- **AI Transaction Parsing (`GroqService.js`, `FinnaParser.js`):** Parses natural-language financial entries and normalizes structured transaction fields automatically.
- **Goal Allocation & Financial Metrics (`Store.js`):** Manages personal/freelance budgets, savings goals, goal deletion/allocation logic, and real-time summary metrics.
- **Visual Activity Heatmap (`HeatmapRenderer.js`):** Renders spending and financial activity trends in a clean visual heatmap.
- **Serverless Cloud Sync (`Code.gs`, `ApiClient.js`, `GoogleDriveService.js`):** Connects directly to Google Apps Script and Google Drive without maintaining a dedicated backend server.
- **Onboarding & Dual Theme (Design System v2.1.0):** Includes a welcome onboarding screen and Dark / Light Mode support (`style.css`).
- **Offline-Ready PWA (`manifest.json`, `sw.js`):** Installable as a standalone web app across desktop and mobile devices.
- **Automated Unit Tests (`__tests__/`):** Covers parser normalization, goal allocation/deletion, and metric calculations with Jest (`npm test`) plus a browser test runner (`test-runner.html`).

---

## Tech Stack

- **Frontend:** Vanilla HTML5, CSS3 (Design System v2.1.0 — Dark & Light Mode), ES Modules JavaScript
- **AI & Serverless Backend:** Groq API, Google Apps Script (`Code.gs`), Google Drive API
- **PWA:** Web App Manifest (`manifest.json`), Service Worker (`sw.js`)
- **Testing:** Jest 29 (`jest`, `@jest/globals`)

---

## Project Structure

```text
finna-ai/
├── index.html              # Main application & onboarding welcome screen
├── app.js                  # Application controller & UI event orchestration
├── style.css               # Design system v2.1.0 (Dark & Light Mode)
├── Code.gs                 # Google Apps Script serverless backend
├── manifest.json           # PWA configuration
├── sw.js                   # Service Worker
├── server.ps1              # Local PowerShell static server helper (Windows)
├── test-runner.html        # In-browser test runner
├── js/
│   ├── ApiClient.js        # HTTP client for Apps Script endpoints
│   ├── FinnaParser.js      # Transaction parsing & normalization logic
│   ├── GoogleDriveService.js # Google Drive integration
│   ├── GroqService.js      # Groq AI natural-language parsing service
│   ├── HeatmapRenderer.js  # Activity heatmap visualization
│   └── Store.js            # Application state, goals, & financial metrics
└── __tests__/
    ├── FinnaParser.normalize.test.js
    ├── Store.allocateToGoal.test.js
    ├── Store.deleteGoal.test.js
    └── Store.metrics.test.js
```

---

## Running Locally

1. **Clone the repository:**
   ```bash
   git clone https://github.com/ArgyTataMaulana/finna-ai.git
   cd finna-ai
   ```

2. **Start a local static server:**
   ```bash
   npx serve . -l 3000
   # or on Windows PowerShell:
   ./server.ps1
   ```
   Open `http://localhost:3000` in your browser.

3. **Run the Jest Unit Test Suite:**
   ```bash
   npm install
   npm test
   ```
   *(You can also run `npm run test:coverage` for a coverage report or open `test-runner.html` in the browser.)*

---

## License

MIT License — see [`LICENSE`](./LICENSE) for details.
