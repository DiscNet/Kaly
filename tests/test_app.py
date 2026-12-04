import unittest
from unittest.mock import patch
from app import app, normalize_url, format_args, MediaError

class KalyTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_urls(self):
        video = "abcdefghijk"
        expected = "https://www.youtube.com/watch?v=" + video
        for url in (expected, "https://youtu.be/" + video, "https://music.youtube.com/watch?v=" + video,
                    "https://www.youtube.com/shorts/" + video):
            self.assertEqual(normalize_url(url), expected)

    def test_reject_arbitrary_hosts(self):
        for url in ("https://example.com/watch?v=abcdefghijk",
                    "https://youtube.com.evil.test/watch?v=abcdefghijk",
                    "https://youtube.com@evil.test/watch?v=abcdefghijk",
                    "https://youtube.com/playlist?list=123",
                    "http://127.0.0.1/"):
            with self.assertRaises(MediaError):
                normalize_url(url)

    def test_home(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Kaly", response.data)

    def test_permission_required(self):
        self.assertEqual(self.client.post("/api/download", json={}).status_code, 400)

    def test_format_validation(self):
        self.assertEqual(format_args("audio","192")[1], "mp3")
        self.assertEqual(format_args("video","720")[1], "mp4")
        with self.assertRaises(MediaError):
            format_args("video","9000")

    @patch("app.run_extractor", return_value='{"title":"Test","duration":25,"age_limit":0,"availability":"public"}')
    def test_inspect(self, _):
        result = self.client.post("/api/inspect", json={"url":"https://youtu.be/abcdefghijk","authorized":True})
        self.assertEqual(result.status_code,200)
        self.assertEqual(result.json["duration"],25)

    @patch("app.run_extractor", return_value='{"title":"Test","duration":25,"age_limit":18}')
    def test_restricted(self, _):
        result = self.client.post("/api/inspect", json={"url":"https://youtu.be/abcdefghijk","authorized":True})
        self.assertEqual(result.status_code,403)

    def test_pages_cors(self):
        headers = {"Origin": "https://discnet.github.io", "Access-Control-Request-Method": "POST",
                   "Access-Control-Request-Headers": "Content-Type"}
        response = self.client.options("/api/download", headers=headers)
        self.assertEqual(response.headers.get("Access-Control-Allow-Origin"), "https://discnet.github.io")
        self.assertIn("POST", response.headers.get("Access-Control-Allow-Methods", ""))

    def test_other_origin_blocked(self):
        response = self.client.post("/api/inspect", json={}, headers={"Origin":"https://other.example"})
        self.assertEqual(response.status_code, 403)
        self.assertNotIn("Access-Control-Allow-Origin", response.headers)

    def test_static_assets(self):
        self.assertEqual(self.client.get("/static/app.js").status_code, 200)
        self.assertEqual(self.client.get("/static/config.js").status_code, 200)
