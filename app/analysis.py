import base64
import io
import re
from collections import Counter

import emoji
import matplotlib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from wordcloud import WordCloud

matplotlib.use("Agg")  # Non-interactive backend

STOPWORDS = {
    "the", "a", "an", "is", "it", "in", "on", "at", "to", "and", "or",
    "but", "of", "for", "with", "this", "that", "was", "are", "be",
    "have", "had", "has", "he", "she", "they", "we", "you", "i", "my",
    "your", "his", "her", "their", "our", "me", "him", "them", "us",
    "so", "if", "as", "by", "do", "did", "will", "just", "from", "up",
    "not", "no", "yes", "ok", "okay", "hi", "hello", "hey", "yeah",
    "yep", "nope", "oh", "ah", "hmm", "lol", "haha", "hehe", "omg",
    "media", "omitted", "message", "deleted", "null", "image", "video",
    "audio", "sticker", "gif", "document",
}

WEEKDAY_ORDER = [
    "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"
]


def _extract_emojis(text: str) -> list[str]:
    return [ch for ch in text if ch in emoji.EMOJI_DATA]


def compute_stats(df: pd.DataFrame) -> dict:
    total_messages = len(df)
    total_words = int(df["word_count"].sum())
    total_media = int(df["is_media"].sum())
    active_days = df["date"].nunique()
    total_emojis = df["message"].apply(_extract_emojis).apply(len).sum()

    # Per-user stats
    user_counts = df["sender"].value_counts()
    user_stats = [
        {
            "name": name,
            "messages": int(count),
            "percentage": round(count / total_messages * 100, 1),
            "words": int(df[df["sender"] == name]["word_count"].sum()),
            "media": int(df[(df["sender"] == name) & df["is_media"]].shape[0]),
        }
        for name, count in user_counts.items()
    ]

    # Timeline — messages per day
    timeline = (
        df.groupby("date").size().reset_index(name="count")
    )
    timeline["date"] = timeline["date"].astype(str)
    timeline_data = timeline.to_dict(orient="records")

    # Hourly activity
    hourly = df.groupby("hour").size().reindex(range(24), fill_value=0)
    hourly_data = [{"hour": h, "count": int(c)} for h, c in hourly.items()]

    # Weekday activity
    weekday = (
        df.groupby("weekday")
        .size()
        .reindex(WEEKDAY_ORDER, fill_value=0)
    )
    weekday_data = [{"day": d, "count": int(c)} for d, c in weekday.items()]

    # Monthly activity
    monthly = df.groupby(["year", "month"]).size().reset_index(name="count")
    monthly["label"] = monthly.apply(
        lambda r: f"{r['year']}-{r['month']:02d}", axis=1
    )
    monthly_data = monthly[["label", "count"]].to_dict(orient="records")

    # Top emojis
    all_emojis = []
    for msg in df["message"]:
        all_emojis.extend(_extract_emojis(msg))
    emoji_counts = Counter(all_emojis).most_common(20)
    top_emojis = [{"emoji": e, "count": c} for e, c in emoji_counts]

    # Top words
    all_words = []
    for msg in df["message"]:
        if msg.lower() == "<media omitted>":
            continue
        words = re.findall(r"[a-zA-Z']+", msg.lower())
        all_words.extend(w for w in words if w not in STOPWORDS and len(w) > 2)
    word_freq = Counter(all_words).most_common(30)
    top_words = [{"word": w, "count": c} for w, c in word_freq]

    # Heatmap: hour (0-23) × weekday (0=Mon…6=Sun)
    df2 = df.copy()
    df2["weekday_num"] = df2["datetime"].dt.weekday  # 0=Mon
    heatmap_matrix = (
        df2.groupby(["weekday_num", "hour"])
        .size()
        .unstack(fill_value=0)
        .reindex(index=range(7), columns=range(24), fill_value=0)
    )
    heatmap_data = heatmap_matrix.values.tolist()  # shape 7×24

    # Busiest hour & day
    busiest_hour = int(hourly.idxmax())
    busiest_day = weekday.idxmax()

    # Most active user
    most_active = user_stats[0]["name"] if user_stats else "N/A"

    return {
        "summary": {
            "total_messages": total_messages,
            "total_words": total_words,
            "total_media": total_media,
            "active_days": active_days,
            "total_emojis": int(total_emojis),
            "total_users": len(user_stats),
            "busiest_hour": busiest_hour,
            "busiest_day": busiest_day,
            "most_active_user": most_active,
            "date_range": {
                "start": str(df["date"].min()),
                "end": str(df["date"].max()),
            },
        },
        "user_stats": user_stats,
        "timeline": timeline_data,
        "hourly": hourly_data,
        "weekday": weekday_data,
        "monthly": monthly_data,
        "top_emojis": top_emojis,
        "top_words": top_words,
        "heatmap": heatmap_data,  # 7 rows (days) × 24 cols (hours)
    }


def generate_wordcloud(df: pd.DataFrame) -> str:
    """Generate a word-cloud PNG and return as base64 string."""
    text = " ".join(
        msg for msg in df["message"]
        if msg.lower() not in ("<media omitted>", "")
    )
    if not text.strip():
        return ""

    wc = WordCloud(
        width=900,
        height=450,
        background_color="#0d1117",
        colormap="cool",
        stopwords=STOPWORDS,
        max_words=150,
        min_font_size=10,
        prefer_horizontal=0.8,
    ).generate(text)

    fig, ax = plt.subplots(figsize=(9, 4.5), facecolor="#0d1117")
    ax.imshow(wc, interpolation="bilinear")
    ax.axis("off")
    plt.tight_layout(pad=0)

    buf = io.BytesIO()
    plt.savefig(buf, format="png", dpi=120, bbox_inches="tight",
                facecolor="#0d1117")
    plt.close(fig)
    buf.seek(0)

    return base64.b64encode(buf.read()).decode("utf-8")
