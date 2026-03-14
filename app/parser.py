import re
import pandas as pd
from datetime import datetime


# Regex patterns for different WhatsApp date formats
PATTERNS = [
    # 24h: DD/MM/YYYY, HH:MM - sender: message
    r"(\d{1,2}/\d{1,2}/\d{2,4}),\s(\d{1,2}:\d{2})\s-\s([^:]+):\s(.*)",
    # 12h with AM/PM: DD/MM/YYYY, HH:MM AM/PM - sender: message
    r"(\d{1,2}/\d{1,2}/\d{2,4}),\s(\d{1,2}:\d{2}\s[AP]M)\s-\s([^:]+):\s(.*)",
    # MM/DD/YYYY format
    r"(\d{1,2}/\d{1,2}/\d{4}),\s(\d{1,2}:\d{2}\s[AP]M)\s-\s([^:]+):\s(.*)",
]

DATETIME_FORMATS = [
    "%d/%m/%Y, %H:%M",
    "%d/%m/%Y, %I:%M %p",
    "%m/%d/%Y, %I:%M %p",
    "%d/%m/%y, %H:%M",
    "%d/%m/%y, %I:%M %p",
    "%m/%d/%y, %I:%M %p",
]

MEDIA_MSG = "<media omitted>"
SYSTEM_KEYWORDS = [
    "messages and calls are end-to-end encrypted",
    "changed the subject",
    "added you",
    "left",
    "joined using this group's invite link",
    "changed this group's icon",
    "changed the group description",
    "you were added",
    "you joined",
    "created group",
    "you created group",
    "security code changed",
]


def _parse_datetime(date_str: str, time_str: str) -> datetime | None:
    combined = f"{date_str}, {time_str}"
    for fmt in DATETIME_FORMATS:
        try:
            return datetime.strptime(combined, fmt)
        except ValueError:
            continue
    return None


def _is_system_message(message: str) -> bool:
    msg_lower = message.lower()
    return any(kw in msg_lower for kw in SYSTEM_KEYWORDS)


def parse_whatsapp_chat(text: str) -> pd.DataFrame:
    """
    Parse raw WhatsApp chat export text into a DataFrame.
    Supports both 24h and 12h (AM/PM) formats.
    """
    lines = text.splitlines()
    records = []
    current = None

    # Combined pattern tries all variants
    master_pattern = re.compile(
        r"^(\d{1,2}/\d{1,2}/\d{2,4}),\s(\d{1,2}:\d{2}(?:\s[AP]M)?)\s-\s([^:]+):\s(.*)"
    )
    system_pattern = re.compile(
        r"^(\d{1,2}/\d{1,2}/\d{2,4}),\s(\d{1,2}:\d{2}(?:\s[AP]M)?)\s-\s(.*)"
    )

    for line in lines:
        match = master_pattern.match(line)
        if match:
            if current:
                records.append(current)
            date_str, time_str, sender, message = match.groups()
            dt = _parse_datetime(date_str, time_str)
            if dt is None:
                continue
            current = {
                "datetime": dt,
                "sender": sender.strip(),
                "message": message.strip(),
                "is_media": message.strip().lower() == MEDIA_MSG,
                "is_system": False,
            }
        else:
            sys_match = system_pattern.match(line)
            if sys_match and _is_system_message(sys_match.group(3)):
                if current:
                    records.append(current)
                    current = None
            elif current:
                # Continuation of previous message
                current["message"] += "\n" + line.strip()

    if current:
        records.append(current)

    if not records:
        raise ValueError(
            "No messages could be parsed. Make sure you're uploading a valid "
            "WhatsApp chat export (.txt file)."
        )

    df = pd.DataFrame(records)
    df = df[~df["is_system"]]
    df["hour"] = df["datetime"].dt.hour
    df["day"] = df["datetime"].dt.day
    df["month"] = df["datetime"].dt.month
    df["year"] = df["datetime"].dt.year
    df["weekday"] = df["datetime"].dt.day_name()
    df["date"] = df["datetime"].dt.date
    df["word_count"] = df["message"].apply(
        lambda m: 0 if m.lower() == MEDIA_MSG else len(m.split())
    )

    return df
