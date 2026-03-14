# WhatsApp Chat Analyzer

A full-stack, easy-to-use application to instantly analyze your exported WhatsApp group chats. Simply export a WhatsApp chat `.txt` file from your device, upload it to the application, and get a beautiful, clean dashboard showing comprehensive statistics and visual insights.

## Features

- **Robust Parsing:** Handles both 12-hour and 24-hour timestamp formats from WhatsApp chat exports natively.
- **Deep Analytics Engine:** Computes over 15 targeted data points in seconds.
- **Interactive Dashboard:** Beautiful, clean, and fast dashboard using `Chart.js`.
- **Insights included:**
  - Total Message, Word, and Emojis count
  - Media sharing percentages
  - Message Timeline graph
  - Active Hours & Weekdays bar charts
  - Hour × Day Activity Heatmap
  - Top Senders Leaderboard & Doughnut chart
  - Top Emojis
  - Dynamically generated Word Cloud image
- **Privacy-First:** All files are parsed entirely in memory and immediately discarded. Never stored persistently.

## Tech Stack
- **Backend:** Python, FastAPI, Pandas, Uvicorn (Gunicorn for production)
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Chart.js

## Running Locally

### Prerequisites
- Python 3.10+
- `pip`

### Setup

1. **Clone the repository and install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

2. **Run the local development server:**
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

3. **Use the Application:**
   Open your browser and navigate to `http://localhost:8000`.

## Exporting Your Chat from WhatsApp
1. Open the specific chat/group on your phone.
2. Tap the `⋮` menu > **More** > **Export chat**.
3. Choose **Without Media** to generate a single `.txt` file.
4. Transfer that file to your computer and drag it into the running application.

## Deployment (Render.com)

This application is ready out-of-the-box for free deployment on Render.

1. Create a new GitHub repository and push this project's code to it.
2. Sign up and log in to [Render](https://render.com).
3. Connect your GitHub account.
4. Go to **New +** -> **Blueprint**.
5. Select your repository.
6. Render will automatically read the `render.yaml` configuration file and deploy the Web Service using `gunicorn`.
