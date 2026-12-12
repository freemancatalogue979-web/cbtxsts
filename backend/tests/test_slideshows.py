"""Slideshows: any member creates, team vs private visibility, author/admin edits, trash, calendar."""

from __future__ import annotations

import unittest

from app.models import Notification, Slideshow, TrashItem
from tests import test_clover_ai as fixture
from tests.test_clover_ai import request

DECK = {"chapters": [{"id": "c1", "title": "Laning", "slides": [
    {"id": "s1", "layout": "title", "title": "Welcome", "duration": 6},
    {"id": "s2", "layout": "image", "title": "Wave", "image": "/api/files/abc.png", "duration": 10},
]}, {"id": "c2", "title": "Objectives", "slides": [{"id": "s3", "layout": "bullets", "title": "Turtle", "hero": "Tigreal"}]}],
    "settings": {"duration": 8}}


class SlideshowTests(unittest.TestCase):
    setUp = fixture.CloverAITests.setUp
    tearDown = fixture.CloverAITests.tearDown

    def req(self, method, path, who="owner", payload=None):
        return request(method, "/api/slideshows" + path, self.tokens[who], payload)

    def test_create_list_and_summary(self):
        status, show, _ = self.req("POST", "", payload={"title": "Lane control 101", "theme": "neon", "data": DECK,
                                                       "scheduled_date": "2026-10-20", "scheduled_time": "19:30"})
        self.assertEqual(status, 201)
        self.assertEqual((show["chapter_count"], show["slide_count"], show["runtime"]), (2, 3, 24))
        self.assertEqual((show["cover"], show["theme"], show["author_name"], show["can_edit"]), ("/api/files/abc.png", "neon", "OwnIGN", True))
        listed = self.req("GET", "", "other")[1]
        self.assertEqual([s["id"] for s in listed], [show["id"]])
        self.assertNotIn("data", listed[0])
        self.assertFalse(listed[0]["can_edit"])
        self.assertEqual(self.req("GET", f"/{show['id']}", "other")[1]["data"]["chapters"][1]["title"], "Objectives")
        with self.factory() as db:  # team was told about the scheduled lesson
            self.assertEqual(db.query(Notification).filter_by(kind="slideshow").count(), 2)
        cal = request("GET", "/api/events/calendar", self.tokens["other"])[1]
        entry = next(i for i in cal if i["source"] == "slideshow")
        self.assertEqual((entry["slideshow_id"], entry["date"], entry["time"]), (show["id"], "2026-10-20", "19:30"))

    def test_strategy_edits_have_type_and_existing_visibility_rules(self):
        data = {"kind": "strategy-edit", "chapters": [], "scenes": [{"id": "a", "type": "hero", "hero": "Masha"}]}
        status, edit, _ = self.req("POST", "", payload={"title": "Masha plan", "data": data})
        self.assertEqual(status, 201)
        self.assertEqual(edit["kind"], "strategy-edit")
        self.assertEqual(self.req("GET", "", "other")[1][0]["kind"], "strategy-edit")
        self.assertEqual(self.req("GET", f"/{edit['id']}", "other")[1]["data"], data)
        self.assertEqual(self.req("PATCH", f"/{edit['id']}", "other", {"title": "No"})[0], 403)
        private = self.req("POST", "", payload={"title": "Private edit", "data": data, "visibility": "private"})[1]
        self.assertEqual(self.req("GET", f"/{private['id']}", "admin")[0], 404)
        self.assertEqual(self.req("DELETE", f"/{edit['id']}")[0], 204)
        with self.factory() as db:
            self.assertEqual(db.query(TrashItem).filter_by(kind="slideshow").count(), 1)

    def test_strategy_keyframes_survive_save_and_copy(self):
        scene = {"id": "scene1", "type": "map", "tokens": [{"id": "hero1", "hero": "Masha", "x": 20, "y": 30,
                 "keyframes": [{"time": 2.5, "x": 70, "y": 80}]}],
                 "arrows": [{"id": "arrow1", "x1": 20, "y1": 30, "x2": 70, "y2": 80, "curve": "up"}]}
        scene["cameraFrames"] = [{"time": 2, "x": -10, "y": 15, "zoom": 1.5}]
        scene["captions"] = [{"id": "caption1", "start": 0, "end": 3, "text": "Watch Masha"}]
        scene["zones"] = [{"id": "zone1", "kind": "vision", "x": 40, "y": 45, "radius": 10, "label": "Vision"}]
        scene["tokens"][0]["styleFrames"] = [{"time": 2, "scale": 1.5, "rotation": 20, "opacity": 0.5}]
        data = {"kind": "strategy-edit", "chapters": [], "scenes": [scene]}
        created = self.req("POST", "", payload={"title": "Keyframes", "data": data})[1]
        self.assertEqual(self.req("GET", f"/{created['id']}", "other")[1]["data"], data)
        copied = self.req("POST", f"/{created['id']}/duplicate", "other")[1]
        self.assertEqual(copied["data"], data)
        self.assertEqual(copied["visibility"], "private")
        self.assertEqual(self.req("GET", f"/{copied['id']}", "owner")[0], 404)

    def test_strategy_publish_and_return_to_private(self):
        data = {"kind": "strategy-edit", "chapters": [], "scenes": []}
        created = self.req("POST", "", payload={"title": "Draft edit", "visibility": "private", "data": data})[1]
        path = f"/{created['id']}"
        self.assertEqual(self.req("GET", path, "other")[0], 404)
        self.assertEqual(self.req("GET", path, "admin")[0], 404)
        self.assertEqual(self.req("PATCH", path, payload={"visibility": "team"})[1]["visibility"], "team")
        self.assertEqual(self.req("GET", path, "other")[0], 200)
        self.assertEqual(self.req("PATCH", path, "other", {"visibility": "private"})[0], 403)
        self.assertEqual(self.req("PATCH", path, "admin", {"visibility": "private"})[1]["visibility"], "private")
        self.assertEqual(self.req("GET", path, "admin")[0], 404)
        self.assertEqual(self.req("GET", path, "owner")[0], 200)

    def test_private_is_author_only_even_for_admin(self):
        show = self.req("POST", "", payload={"title": "My draft deck", "visibility": "private"})[1]
        for who in ("other", "admin"):
            self.assertEqual(self.req("GET", "", who)[1], [])
            self.assertEqual(self.req("GET", f"/{show['id']}", who)[0], 404)
            self.assertEqual(self.req("PATCH", f"/{show['id']}", who, {"title": "x"})[0], 404)

    def test_edit_rules_validation_and_trash(self):
        show = self.req("POST", "", payload={"title": "Team deck", "theme": "unknown-theme"})[1]
        self.assertEqual(show["theme"], "cinema")
        self.assertEqual(self.req("PATCH", f"/{show['id']}", "other", {"title": "hack"})[0], 403)
        self.assertEqual(self.req("PATCH", f"/{show['id']}", "admin", {"title": "Admin fix"})[1]["title"], "Admin fix")
        self.assertEqual(self.req("PATCH", f"/{show['id']}", payload={"scheduled_time": "25:00"})[0], 422)
        self.assertEqual(self.req("POST", "", payload={"title": ""})[0], 422)
        too_many = {"chapters": [{"id": str(i), "slides": []} for i in range(41)]}
        self.assertEqual(self.req("POST", "", payload={"title": "Huge", "data": too_many})[0], 422)
        dup = self.req("POST", f"/{show['id']}/duplicate", "other")[1]
        self.assertEqual((dup["visibility"], dup["can_edit"]), ("private", True))
        self.assertEqual(self.req("DELETE", f"/{show['id']}", "other")[0], 403)
        self.assertEqual(self.req("DELETE", f"/{show['id']}")[0], 204)
        with self.factory() as db:
            self.assertIsNone(db.get(Slideshow, show["id"]))
            self.assertEqual(db.query(TrashItem).filter_by(kind="slideshow").count(), 1)


if __name__ == "__main__":
    unittest.main()
