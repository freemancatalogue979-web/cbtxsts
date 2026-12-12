"""Cinematic slideshows: chapters of slides for lessons, briefings and reviews.

Any member can make one. Team slideshows are visible to everyone; private ones only to their
author (not even admins). The author or an admin can edit a team slideshow; deleting moves it to Trash.
"""
from __future__ import annotations

import json
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..deps import get_current_user, get_db
from ..models import Slideshow, User, dumps, loads
from ..trash import send_to_trash
from .notifications import notify

router = APIRouter(prefix="/slideshows", tags=["slideshows"])

THEMES = {"cinema", "clover", "neon", "royal", "ember", "frost", "noir", "dawn"}
MAX_DATA_BYTES = 1_500_000
MAX_CHAPTERS = 40
MAX_SLIDES = 400


def _check_time(value: str | None) -> str | None:
    if value is None or value == "":
        return value
    parts = value.split(":")
    if len(parts) != 2 or not all(p.isdigit() and len(p) == 2 for p in parts) or int(parts[0]) > 23 or int(parts[1]) > 59:
        raise ValueError("Use HH:MM for the time")
    return value


def _check_data(value: dict | None) -> dict | None:
    if value is None:
        return value
    if len(json.dumps(value)) > MAX_DATA_BYTES:
        raise ValueError("This slideshow is too big. Split it into two.")
    chapters = value.get("chapters", [])
    if not isinstance(chapters, list) or len(chapters) > MAX_CHAPTERS:
        raise ValueError(f"Up to {MAX_CHAPTERS} chapters")
    slides = sum(len(c.get("slides", [])) for c in chapters if isinstance(c, dict) and isinstance(c.get("slides", []), list))
    if slides > MAX_SLIDES:
        raise ValueError(f"Up to {MAX_SLIDES} slides")
    return value


class SlideshowIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=2000)
    theme: str = "cinema"
    scheduled_date: date | None = None
    scheduled_time: str = ""
    visibility: str = "team"
    data: dict | None = None

    @field_validator("scheduled_time")
    @classmethod
    def valid_time(cls, v):  # noqa: ANN001, ANN206
        return _check_time(v)

    @field_validator("data")
    @classmethod
    def valid_data(cls, v):  # noqa: ANN001, ANN206
        return _check_data(v)

    @field_validator("theme")
    @classmethod
    def known_theme(cls, v: str) -> str:
        return v if v in THEMES else "cinema"

    @field_validator("visibility")
    @classmethod
    def known_visibility(cls, v: str) -> str:
        return "private" if v == "private" else "team"


class SlideshowPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    theme: str | None = None
    scheduled_date: date | None = None
    scheduled_time: str | None = None
    visibility: str | None = None
    data: dict | None = None

    @field_validator("scheduled_time")
    @classmethod
    def valid_time(cls, v):  # noqa: ANN001, ANN206
        return _check_time(v)

    @field_validator("data")
    @classmethod
    def valid_data(cls, v):  # noqa: ANN001, ANN206
        return _check_data(v)

    @field_validator("theme")
    @classmethod
    def known_theme(cls, v: str | None) -> str | None:
        return None if v is None else (v if v in THEMES else "cinema")

    @field_validator("visibility")
    @classmethod
    def known_visibility(cls, v: str | None) -> str | None:
        return None if v is None else ("private" if v == "private" else "team")


def _summary(data: dict) -> dict:
    chapters = [c for c in data.get("chapters", []) if isinstance(c, dict)]
    slides = [s for c in chapters for s in (c.get("slides") or []) if isinstance(s, dict)]
    default = (data.get("settings") or {}).get("duration", 8) if isinstance(data.get("settings"), dict) else 8
    seconds = 0
    for s in slides:
        try:
            seconds += max(2, min(600, float(s.get("duration") or default)))
        except (TypeError, ValueError):
            seconds += 8
    cover = next((s.get("image") for s in slides if isinstance(s.get("image"), str) and s.get("image")), "")
    hero = next((s.get("hero") for s in slides if isinstance(s.get("hero"), str) and s.get("hero")), "")
    return {"chapter_count": len(chapters), "slide_count": len(slides), "runtime": round(seconds), "cover": cover, "cover_hero": hero}


def slideshow_out(row: Slideshow, user: User, authors: dict[int, User] | None = None, full: bool = True) -> dict:
    data = loads(row.data) or {}
    author = (authors or {}).get(row.author_id) if row.author_id else None
    out = {
        "id": row.id, "title": row.title, "description": row.description, "theme": row.theme,
        "scheduled_date": row.scheduled_date.isoformat() if row.scheduled_date else None,
        "scheduled_time": row.scheduled_time or "", "visibility": row.visibility,
        "author_id": row.author_id, "author_name": (author.ign or author.name) if author else "",
        "can_edit": _can_edit(row, user),
        "kind": "strategy-edit" if data.get("kind") == "strategy-edit" else "slideshow",
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        **_summary(data),
    }
    if full:
        out["data"] = data
    return out


def _visible(row: Slideshow, user: User) -> bool:
    return row.visibility == "team" or row.author_id == user.id


def _can_edit(row: Slideshow, user: User) -> bool:
    if row.author_id == user.id:
        return True
    return row.visibility == "team" and user.role == "admin"


def _get(db: Session, sid: int, user: User) -> Slideshow:
    row = db.get(Slideshow, sid)
    if row is None or not _visible(row, user):
        raise HTTPException(status_code=404, detail="Slideshow not found")
    return row


def _authors(db: Session, rows: list[Slideshow]) -> dict[int, User]:
    ids = {r.author_id for r in rows if r.author_id}
    return {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids)))} if ids else {}


def _announce(db: Session, row: Slideshow, user: User) -> None:
    if row.visibility != "team" or row.scheduled_date is None:
        return
    when = row.scheduled_date.strftime("%a %d %b") + (f" at {row.scheduled_time}" if row.scheduled_time else "")
    members = list(db.scalars(select(User.id).where(User.active.is_(True))))
    notify(db, user, members, "slideshow", f"Slideshow: {row.title}", f"Scheduled for {when}.", f"#/slides/{row.id}")


@router.get("")
@router.get("/")
def list_slideshows(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(
        select(Slideshow).where(or_(Slideshow.visibility == "team", Slideshow.author_id == user.id))
        .order_by(Slideshow.updated_at.desc())
    ).all()
    authors = _authors(db, list(rows))
    return [slideshow_out(r, user, authors, full=False) for r in rows]


@router.post("", status_code=201)
@router.post("/", status_code=201)
def create_slideshow(payload: SlideshowIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = Slideshow(
        title=payload.title.strip(), description=payload.description.strip(), theme=payload.theme,
        scheduled_date=payload.scheduled_date, scheduled_time=payload.scheduled_time or "",
        visibility=payload.visibility, author_id=user.id,
        data=dumps(payload.data or {"chapters": [], "settings": {}}),
    )
    db.add(row)
    db.flush()
    _announce(db, row, user)
    db.commit()
    db.refresh(row)
    return slideshow_out(row, user, _authors(db, [row]))


@router.get("/{sid}")
def get_slideshow(sid: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = _get(db, sid, user)
    return slideshow_out(row, user, _authors(db, [row]))


@router.patch("/{sid}")
def update_slideshow(sid: int, payload: SlideshowPatch, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = _get(db, sid, user)
    if not _can_edit(row, user):
        raise HTTPException(status_code=403, detail="Only the author or an admin can edit this slideshow")
    fields = payload.model_dump(exclude_unset=True)
    before = (row.scheduled_date, row.scheduled_time, row.visibility)
    for key, value in fields.items():
        if key == "data":
            if value is not None:
                row.data = dumps(value)
        elif key == "title":
            if value:
                row.title = value.strip()
        elif key in {"theme", "visibility", "description"}:
            if value is not None:
                setattr(row, key, value)
        elif key == "scheduled_time":
            row.scheduled_time = value or ""
        else:
            setattr(row, key, value)
    if (row.scheduled_date, row.scheduled_time, row.visibility) != before:
        _announce(db, row, user)
    db.commit()
    db.refresh(row)
    return slideshow_out(row, user, _authors(db, [row]))


@router.post("/{sid}/duplicate", status_code=201)
def duplicate_slideshow(sid: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = _get(db, sid, user)
    copy = Slideshow(
        title=f"{row.title} (copy)"[:160], description=row.description, theme=row.theme,
        scheduled_date=None, scheduled_time="", visibility="private", data=row.data, author_id=user.id,
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    return slideshow_out(copy, user, _authors(db, [copy]))


@router.delete("/{sid}", status_code=204)
def delete_slideshow(sid: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = _get(db, sid, user)
    if not _can_edit(row, user):
        raise HTTPException(status_code=403, detail="Only the author or an admin can delete this slideshow")
    private = row.visibility == "private"
    send_to_trash(db, [row], user=user, kind="slideshow", area="slides", label=row.title,
                  restricted=private, viewers=[row.author_id] if private else ())
    db.delete(row)
    db.commit()
    return Response(status_code=204)
