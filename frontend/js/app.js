/* ============================================================
   app.js — Upload page logic
   ============================================================ */
const API_BASE = "";   // Same origin; FastAPI serves everything

const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const uploadProgress = document.getElementById("uploadProgress");
const progressFill = document.getElementById("progressFill");
const progressLabel = document.getElementById("progressLabel");
const errorAlert = document.getElementById("errorAlert");
const successAlert = document.getElementById("successAlert");

// ── Drag & Drop ──────────────────────────────────────────────
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});

["dragleave", "dragend"].forEach((ev) =>
  dropZone.addEventListener(ev, () => dropZone.classList.remove("drag-over"))
);

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

// ── Button ───────────────────────────────────────────────────
browseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});
dropZone.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  if (fileInput.files[0]) handleFile(fileInput.files[0]);
});

// ── Upload ───────────────────────────────────────────────────
async function handleFile(file) {
  hideAlerts();

  if (!file.name.endsWith(".txt")) {
    showError("Please upload a .txt file exported from WhatsApp.");
    return;
  }

  // Show progress UI
  dropZone.style.display = "none";
  uploadProgress.style.display = "block";
  animateProgress(0, 60, 1200);

  const formData = new FormData();
  formData.append("file", file);

  try {
    progressLabel.textContent = "Parsing your chat messages…";
    const res = await fetch(`${API_BASE}/api/upload`, {
      method: "POST",
      body: formData,
    });

    animateProgress(60, 90, 600);
    progressLabel.textContent = "Computing analytics…";

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Upload failed.");
    }

    const data = await res.json();
    animateProgress(90, 100, 300);
    progressLabel.textContent = "Redirecting to dashboard…";

    // Store session
    localStorage.setItem("chatSessionId", data.session_id);
    localStorage.setItem("chatSummary", JSON.stringify(data.summary));

    showSuccess(
      `✅ Parsed ${data.summary.total_messages.toLocaleString()} messages from ${data.summary.total_users} users. Redirecting…`
    );

    setTimeout(() => {
      window.location.href = "/dashboard";
    }, 900);
  } catch (err) {
    uploadProgress.style.display = "none";
    dropZone.style.display = "block";
    showError(err.message || "Something went wrong. Please try again.");
  }
}

// ── Progress animation ───────────────────────────────────────
function animateProgress(from, to, duration) {
  const start = performance.now();
  progressFill.style.width = from + "%";
  requestAnimationFrame(function step(now) {
    const t = Math.min((now - start) / duration, 1);
    progressFill.style.width = (from + (to - from) * easeOut(t)) + "%";
    if (t < 1) requestAnimationFrame(step);
  });
}
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

// ── Alert helpers ────────────────────────────────────────────
function showError(msg) {
  errorAlert.textContent = "❌ " + msg;
  errorAlert.style.display = "block";
}
function showSuccess(msg) {
  successAlert.textContent = msg;
  successAlert.style.display = "block";
}
function hideAlerts() {
  errorAlert.style.display = "none";
  successAlert.style.display = "none";
}
