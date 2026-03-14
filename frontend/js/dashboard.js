/* ============================================================
   dashboard.js — Analytics dashboard rendering
   ============================================================ */

const API_BASE = "";
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR_LABELS = Array.from({ length: 24 }, (_, i) =>
  i === 0 ? "12a" : i < 12 ? `${i}a` : i === 12 ? "12p" : `${i - 12}p`
);

// Chart.js global defaults
Chart.defaults.color = "#666666";
Chart.defaults.borderColor = "#eeeeee";
Chart.defaults.font.family = "Arial, sans-serif";
Chart.defaults.font.size = 12;

// Palette
const PALETTE = [
  "#63b3ed", "#9f7aea", "#68d391", "#f687b3", "#f6ad55",
  "#4fd1c5", "#fc8181", "#b794f4", "#76e4f7", "#fbd38d",
];

// ── Entry point ──────────────────────────────────────────────
(async function init() {
  const sessionId = localStorage.getItem("chatSessionId");
  if (!sessionId) {
    window.location.href = "/";
    return;
  }

  try {
    // Fetch stats and wordcloud concurrently
    const [statsRes, wcRes] = await Promise.all([
      fetch(`${API_BASE}/api/stats/${sessionId}`),
      fetch(`${API_BASE}/api/wordcloud/${sessionId}`),
    ]);

    if (!statsRes.ok) {
      const err = await statsRes.json();
      throw new Error(err.detail || "Failed to load stats.");
    }

    const stats = await statsRes.json();
    const wc = await wcRes.json();

    renderAll(stats, wc.image_base64);
  } catch (err) {
    document.getElementById("loadingText").textContent =
      "❌ " + (err.message || "Failed to load analytics. Please re-upload your file.");
  }
})();

// ── Render everything ────────────────────────────────────────
function renderAll(stats, wcB64) {
  renderNavDate(stats.summary);
  renderStatCards(stats.summary);
  renderLeaderboard(stats.user_stats);
  renderTimelineChart(stats.timeline);
  renderDoughnutChart(stats.user_stats);
  renderHourlyChart(stats.hourly);
  renderWeekdayChart(stats.weekday);
  renderMonthlyChart(stats.monthly);
  renderHeatmap(stats.heatmap);
  renderEmojiStrip(stats.top_emojis);
  renderWordCloud(wcB64);
  renderWordsChart(stats.top_words);

  // Hide loading overlay
  document.getElementById("loadingOverlay").style.display = "none";
}

// ── Nav date range ───────────────────────────────────────────
function renderNavDate(s) {
  const el = document.getElementById("navDateRange");
  el.textContent = `📅 ${s.date_range.start}  →  ${s.date_range.end}`;
  document.getElementById("dashSubtitle").textContent =
    `${s.total_users} participants · ${s.active_days} active days`;
}

// ── Stat Cards ───────────────────────────────────────────────
function renderStatCards(s) {
  const cards = [
    {
      icon: "💬", iconCls: "icon-blue",
      value: fmt(s.total_messages), label: "Messages",
      sub: `~${Math.round(s.total_messages / Math.max(s.active_days, 1))}/day`,
    },
    {
      icon: "📝", iconCls: "icon-purple",
      value: fmt(s.total_words), label: "Words",
      sub: `~${Math.round(s.total_words / Math.max(s.total_messages, 1))} per msg`,
    },
    {
      icon: "🖼️", iconCls: "icon-green",
      value: fmt(s.total_media), label: "Media Shared",
      sub: `${((s.total_media / Math.max(s.total_messages, 1)) * 100).toFixed(1)}% of msgs`,
    },
    {
      icon: "😄", iconCls: "icon-pink",
      value: fmt(s.total_emojis), label: "Emojis",
      sub: `across all messages`,
    },
    {
      icon: "👥", iconCls: "icon-orange",
      value: s.total_users, label: "Participants",
      sub: `Most active: ${truncate(s.most_active_user, 12)}`,
    },
    {
      icon: "⚡", iconCls: "icon-cyan",
      value: `${s.busiest_hour}:00`, label: "Peak Hour",
      sub: `Busiest day: ${s.busiest_day}`,
    },
  ];

  const grid = document.getElementById("statsGrid");
  grid.innerHTML = cards
    .map(
      (c) => `
    <div class="card stat-card">
      <div class="stat-icon ${c.iconCls}">${c.icon}</div>
      <div class="stat-value text-gradient-blue">${c.value}</div>
      <div class="stat-label">${c.label}</div>
      <div class="stat-sub">${c.sub}</div>
    </div>`
    )
    .join("");
}

// ── Leaderboard ──────────────────────────────────────────────
function renderLeaderboard(users) {
  const top = users.slice(0, 10);
  const maxMsg = top[0]?.messages || 1;
  const rankCls = ["gold", "silver", "bronze"];
  const lb = document.getElementById("leaderboard");

  lb.innerHTML = top
    .map((u, i) => {
      const initials = u.name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
      const color = PALETTE[i % PALETTE.length];
      const barPct = ((u.messages / maxMsg) * 100).toFixed(1);

      return `
      <div class="leaderboard-item">
        <div class="lb-rank ${rankCls[i] || "other"}">${i + 1}</div>
        <div class="lb-avatar" style="background:${color}22; color:${color}">${initials}</div>
        <div class="lb-info">
          <div class="lb-name">${escHtml(u.name)}</div>
          <div class="lb-meta">${fmt(u.messages)} msgs · ${fmt(u.words)} words</div>
        </div>
        <div class="lb-bar-wrap">
          <div class="lb-bar-bg">
            <div class="lb-bar-fill" style="width:${barPct}%; background:${color}; height:100%; border-radius:2px;"></div>
          </div>
          <span class="lb-pct">${u.percentage}%</span>
        </div>
      </div>`;
    })
    .join("");
}

// ── Timeline Chart ───────────────────────────────────────────
function renderTimelineChart(timeline) {
  const ctx = document.getElementById("timelineChart").getContext("2d");
  // Downsample if too many points (>200): weekly aggregation
  let labels, data;
  if (timeline.length > 200) {
    const grouped = {};
    timeline.forEach(({ date, count }) => {
      const week = getWeekLabel(date);
      grouped[week] = (grouped[week] || 0) + count;
    });
    labels = Object.keys(grouped);
    data = Object.values(grouped);
  } else {
    labels = timeline.map((d) => d.date);
    data = timeline.map((d) => d.count);
  }

  new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "Messages",
        data,
        borderColor: "#4facfe",
        backgroundColor: "rgba(79, 172, 254, 0.1)",
        borderWidth: 2,
        tension: 0.4,
        fill: true,
        pointRadius: labels.length > 100 ? 0 : 3,
        pointHoverRadius: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: tooltipStyle() },
      scales: {
        x: {
          ticks: { maxTicksLimit: 10, maxRotation: 0 },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grid: { color: "rgba(255,255,255,0.05)" },
        },
      },
    },
  });
}

// ── Doughnut Chart ───────────────────────────────────────────
function renderDoughnutChart(users) {
  const ctx = document.getElementById("doughnutChart").getContext("2d");
  const top8 = users.slice(0, 8);
  const otherCount = users.slice(8).reduce((s, u) => s + u.messages, 0);
  const labels = top8.map((u) => truncate(u.name, 14));
  const data = top8.map((u) => u.messages);
  if (otherCount > 0) { labels.push("Others"); data.push(otherCount); }

  new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: PALETTE.slice(0, labels.length),
        borderColor: "#0d1117",
        borderWidth: 3,
        hoverOffset: 8,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "65%",
      plugins: {
        legend: {
          position: "right",
          labels: { boxWidth: 12, padding: 12, font: { size: 11 } },
        },
        tooltip: tooltipStyle(),
      },
    },
  });
}

// ── Hourly Bar ───────────────────────────────────────────────
function renderHourlyChart(hourly) {
  const ctx = document.getElementById("hourlyChart").getContext("2d");
  new Chart(ctx, {
    type: "bar",
    data: {
      labels: HOUR_LABELS,
      datasets: [{
        label: "Messages",
        data: hourly.map((h) => h.count),
        backgroundColor: hourly.map((h) =>
          h.count === Math.max(...hourly.map((x) => x.count))
            ? "rgba(79,172,254,0.9)"
            : "rgba(79,172,254,0.3)"
        ),
        borderRadius: 5,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: tooltipStyle() },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, font: { size: 10 } } },
        y: { beginAtZero: true, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

// ── Weekday Bar ──────────────────────────────────────────────
function renderWeekdayChart(weekday) {
  const ctx = document.getElementById("weekdayChart").getContext("2d");
  new Chart(ctx, {
    type: "bar",
    data: {
      labels: weekday.map((w) => w.day.slice(0, 3)),
      datasets: [{
        label: "Messages",
        data: weekday.map((w) => w.count),
        backgroundColor: [
          "rgba(159,122,234,0.35)", "rgba(159,122,234,0.45)",
          "rgba(159,122,234,0.55)", "rgba(159,122,234,0.65)",
          "rgba(159,122,234,0.75)", "rgba(104,211,145,0.7)",
          "rgba(104,211,145,0.5)",
        ],
        borderRadius: 6,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: tooltipStyle() },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

// ── Monthly Bar ──────────────────────────────────────────────
function renderMonthlyChart(monthly) {
  const ctx = document.getElementById("monthlyChart").getContext("2d");
  new Chart(ctx, {
    type: "bar",
    data: {
      labels: monthly.map((m) => m.label),
      datasets: [{
        label: "Messages",
        data: monthly.map((m) => m.count),
        backgroundColor: "rgba(79, 209, 197, 0.45)",
        borderColor: "rgba(79, 209, 197, 0.9)",
        borderWidth: 1,
        borderRadius: 5,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: tooltipStyle() },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 12, maxRotation: 45, font: { size: 10 } },
        },
        y: { beginAtZero: true, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

// ── Heatmap ──────────────────────────────────────────────────
function renderHeatmap(matrix) {
  // matrix: 7 rows (Mon–Sun) × 24 cols (0–23h)
  const container = document.getElementById("heatmapContainer");
  const maxVal = Math.max(...matrix.flat(), 1);

  let html = '<div class="heatmap-grid">';

  // Hour labels row (top)
  html += '<div class="hm-label"></div>';
  HOUR_LABELS.forEach(
    (h) => (html += `<div class="hm-hour-label">${h}</div>`)
  );

  // Data rows
  matrix.forEach((row, dayIdx) => {
    html += `<div class="hm-label">${WEEKDAY_LABELS[dayIdx]}</div>`;
    row.forEach((val) => {
      const intensity = Math.pow(val / maxVal, 0.5);  // sqrt scale looks nicer
      const tooltip = `${val} msg${val !== 1 ? "s" : ""}`;
      html += `<div class="hm-cell" style="--intensity:${intensity.toFixed(3)}" title="${tooltip}"></div>`;
    });
  });

  html += "</div>";
  container.innerHTML = html;

  // Legend
  const legend = document.getElementById("heatmapLegend");
  const steps = 8;
  legend.innerHTML = Array.from({ length: steps }, (_, i) => {
    const intens = (i / (steps - 1)) * 0.85 + 0.05;
    return `<div style="flex:1; height:12px; border-radius:2px; background:rgba(99,179,237,${intens.toFixed(2)})"></div>`;
  }).join("");
}

// ── Emoji Strip ──────────────────────────────────────────────
function renderEmojiStrip(emojis) {
  const strip = document.getElementById("emojiStrip");
  if (!emojis.length) {
    strip.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem;">No emojis found.</p>';
    return;
  }
  strip.innerHTML = emojis
    .slice(0, 20)
    .map(
      (e) => `
      <div class="emoji-chip">
        <span style="font-size:1.3rem">${e.emoji}</span>
        <span class="emoji-count">${fmt(e.count)}</span>
      </div>`
    )
    .join("");
}

// ── Word Cloud ───────────────────────────────────────────────
function renderWordCloud(b64) {
  const wrap = document.getElementById("wordcloudWrap");
  if (!b64) {
    wrap.innerHTML =
      '<p style="color:var(--text-muted); font-size:0.85rem;">No words found.</p>';
    return;
  }
  wrap.innerHTML = `<img class="wordcloud-img" src="data:image/png;base64,${b64}" alt="Word Cloud" />`;
}

// ── Top Words Bar ────────────────────────────────────────────
function renderWordsChart(words) {
  const ctx = document.getElementById("wordsChart").getContext("2d");
  const top20 = words.slice(0, 20);
  new Chart(ctx, {
    type: "bar",
    data: {
      labels: top20.map((w) => w.word),
      datasets: [{
        label: "Uses",
        data: top20.map((w) => w.count),
        backgroundColor: top20.map((_, i) =>
          PALETTE[i % PALETTE.length] + "88"
        ),
        borderColor: top20.map((_, i) => PALETTE[i % PALETTE.length]),
        borderWidth: 1,
        borderRadius: 5,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "x",
      plugins: { legend: { display: false }, tooltip: tooltipStyle() },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 40, font: { size: 11 } } },
        y: { beginAtZero: true, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

// ── Helpers ──────────────────────────────────────────────────
function fmt(n) {
  return Number(n).toLocaleString();
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max) + "…" : str;
}

function escHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getWeekLabel(dateStr) {
  const d = new Date(dateStr);
  const year = d.getFullYear();
  const week = Math.ceil(
    ((d - new Date(year, 0, 1)) / 86400000 + 1) / 7
  );
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function tooltipStyle() {
  return {
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderColor: "#dddddd",
    borderWidth: 1,
    titleColor: "#111111",
    bodyColor: "#333333",
    padding: 10,
    cornerRadius: 4,
  };
}
