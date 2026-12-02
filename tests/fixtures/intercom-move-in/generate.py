"""Write synthetic Intercom REST API v2.16 response bodies.

GET /contacts, /admins and /articles stay as JSON response files. Each line in
conversations.jsonl is one GET /conversations/{id} response, without a wrapper.
The repeated contact represents an overlapping export page.
"""

from datetime import datetime
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent
T0 = int(datetime.fromisoformat("2025-10-26T01:55:00+01:00").timestamp())


def write_json(name, payload):
    (ROOT / name).write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


def listing(data, *, page=1, per_page=150, total=None, next_page=None):
    return {
        "type": "list",
        "data": data,
        "total_count": total if total is not None else len(data),
        "pages": {"type": "pages", "page": page, "per_page": per_page,
                  "total_pages": (total + per_page - 1) // per_page if total is not None else 1,
                  **({"next": next_page} if next_page else {})}
    }


companies = [{
    "type": "company",
    "id": f"{200 + n:024x}",
    "company_id": f"account-{n}",
    "name": f"Willow Harbor account {n}",
    "website": f"https://account-{n}.example.com",
    "created_at": T0 - 86400 * n,
    "updated_at": T0 - 3200,
    "size": 60 + 6 * n,
    "industry": "Design",
} for n in range(1, 9)]
contacts = [{
    "type": "contact",
    "id": f"{n:024x}",
    "workspace_id": "w1ll0whb",
    "role": "lead" if n == 3 else "user",
    "name": {1: "Inés 秋 山", 2: "Márton Ötvös", 3: "Amal ياسين"}.get(n, f"Willow Harbor customer {n}"),
    "email": None if n == 3 else f"willow-customer-{n}@example.com",
    "external_id": f"buyer-{n}" if n != 3 else None,
    "phone": None,
    "unsubscribed_from_emails": n % 2 == 0,
    "has_hard_bounced": n == 6,
    "marked_email_as_spam": n == 7,
    "created_at": T0 - 3600 * n,
    "updated_at": T0 - 2100,
    "custom_attributes": {"Plan": "Studio"} if n == 1 else {},
    "companies": {"data": [{"type": "company", "id": companies[n % 8]["id"], "url": f"/companies/{companies[n % 8]['id']}"}],
                  "total_count": 1, "has_more": False, "url": f"/contacts/{n:024x}/companies"},
} for n in range(1, 121)]
admins = [{
    "type": "admin",
    "id": str(900 + n),
    "name": f"Willow Harbor teammate {n}" if n != 1 else "Minh Žižek",
    "email": f"willow-agent-{n}@example.com",
    "has_inbox_seat": n != 12,
    "away_mode_enabled": n == 11,
    "away_mode_reassign": False,
    "team_ids": [11 if n <= 6 else 22],
} for n in range(1, 13)]
articles = [{
    "type": "article",
    "id": str(7000 + n),
    "title": "Envios internacionais · 海外配送" if n == 1 else f"Willow Harbor guide {n}",
    "description": "Where we ship and how to track your order" if n == 1 else f"Guide {n} summary",
    "body": '<p>Track a parcel in <a href="https://example.com/orders">your orders</a>.</p>' if n == 1 else f"<p>Information for Willow Harbor guide {n}.</p>",
    "state": "draft" if n % 6 == 0 else "published",
    "author_id": 901,
    "created_at": T0 - 86400 * (n + 1),
    "updated_at": T0 - 86400,
    "url": None if n % 6 == 0 else f"https://support.example.com/en/articles/{7000+n}",
    "parent_ids": [501] if n % 6 else [],
    "help_center_audience": "restricted" if n == 2 else "everyone",
} for n in range(1, 25)]


def author(record):
    return {key: record[key] for key in ("type", "id", "name", "email")}


def attachment(name, mime):
    return {"type": "upload", "name": name, "content_type": mime,
            "url": f"https://files.example.com/expired/{name}", "filesize": 88,
            "width": None, "height": None}


def conversation(n):
    customer = contacts[(n - 1) % len(contacts)]
    contact_author = author(customer) | {"type": customer["role"]}
    operator = author(admins[(n - 1) % len(admins)])
    created = T0 + 73 * (n - 1)
    state = ("open", "closed", "snoozed")[(n - 1) % 3]
    channel = "messenger" if n % 2 else "email"
    part_id = 100000 + n * 10
    reply = "Vamos corrigir isto — ありがとうございます"
    if n == 3:
        reply = ("Long trace, batch 001 · 数据; the package arrived after the cutoff. " * 300).strip()
    parts = [
        {"type": "conversation_part", "id": str(part_id + 1), "part_type": "comment",
         "body": f"<p>{reply}</p>", "author": operator,
         "created_at": created + 600, "updated_at": created + 600,
         "redacted": False, "attachments": []},
        {"type": "conversation_part", "id": str(part_id + 2), "part_type": "note",
         "body": f"<p>Private investigation {n} · équipe</p>", "author": operator,
         "created_at": created + 481, "updated_at": created + 481,
         "redacted": False, "attachments": [attachment("desk-note.csv", "text/csv")] if n == 5 else []},
    ]
    if state == "closed":
        parts.append({"type": "conversation_part", "id": str(part_id + 3), "part_type": "close",
                      "body": None, "author": operator, "created_at": created + 700,
                      "updated_at": created + 700, "redacted": False, "attachments": []})
    if n == 1:
        parts.append({"type": "conversation_part", "id": str(part_id + 4), "part_type": "comment",
                      "body": None, "author": contact_author, "created_at": created + 590,
                      "updated_at": created + 590, "redacted": True, "attachments": []})
    source = {"type": "conversation" if channel == "messenger" else "email",
              "id": str(40000 + n), "delivered_as": "customer_initiated",
              "subject": "Lost parcel · 荷物" if n == 1 else f"Willow Harbor case {n}",
              "body": '<p>Café filé ☕ <a href="https://example.com/orders/7">my order</a></p>' if n == 1 else f"<p>Order question {n}.</p>",
              "author": contact_author, "redacted": False,
              "url": "https://example.com/help" if channel == "messenger" else None,
              "attachments": [attachment("delivery-proof.png", "image/png")] if n == 1 else []}
    if n == 4:
        source |= {"body": None, "redacted": True}
    return {
        "type": "conversation", "id": str(550000 + n),
        "title": source["subject"], "created_at": created, "updated_at": created + 721,
        "state": state, "open": state != "closed", "read": n % 2 == 0,
        "statistics": {"last_close_at": created + 700} if state == "closed" else None,
        "waiting_since": None, "snoozed_until": created + 365 * 86400 if state == "snoozed" else None,
        "priority": "high" if n == 1 else "none",
        "admin_assignee_id": int(operator["id"]), "team_assignee_id": None,
        "channel": None if n == 2 else {"initial": channel, "current": channel},
        "source": source, "contacts": {"type": "contact.list", "contacts": [{"type": "contact", "id": customer["id"]}]},
        "tags": {"type": "tag.list", "tags": [{"type": "tag", "id": "201", "name": "Delivery · 配送"}]},
        "conversation_parts": {"type": "conversation_part.list",
                               "conversation_parts": parts, "total_count": len(parts)},
    }


write_json("contacts.json", listing(contacts[:75], per_page=75, total=len(contacts),
                                   next_page={"page": 2, "starting_after": "d2lsbG93LWhhcmJvci1wYWdlLTI="}))
write_json("contacts-page-2.json", listing(contacts[75:], page=2, per_page=75, total=len(contacts)))
write_json("contacts-overlap.json", contacts[-1])
write_json("companies.json", {"type": "company.list", "companies": companies, "total_count": len(companies),
                             "pages": {"type": "pages", "page": 1, "per_page": 50, "total_pages": 1}})
write_json("admins.json", {"type": "admin.list", "admins": admins})
write_json("articles.json", listing(articles))
with (ROOT / "conversations.jsonl").open("w") as out:
    for n in range(1, 301):
        out.write(json.dumps(conversation(n), ensure_ascii=False, separators=(",", ":")) + "\n")
