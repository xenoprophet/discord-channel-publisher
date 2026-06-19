from __future__ import annotations

import base64
import json
import mimetypes
import os
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import requests
import webview


APP_DIR = Path(__file__).resolve().parent
WEB_DIR = APP_DIR / "web"
ICON_PATH = APP_DIR / "assets" / "app.ico"
DISCORD_API = "https://discord.com/api/v10"


class PublishError(Exception):
    pass


@dataclass
class PublishResult:
    index: int
    ok: bool
    message: str


class DiscordClient:
    def __init__(self, config: dict[str, Any]) -> None:
        self.mode = config.get("mode", "webhook")
        self.webhook_url = (config.get("webhookUrl") or "").strip()
        self.bot_token = (config.get("botToken") or "").strip()
        self.channel_id = (config.get("channelId") or "").strip()
        self.username = (config.get("username") or "").strip()
        self.avatar_url = (config.get("avatarUrl") or "").strip()

    def validate(self) -> None:
        if self.mode == "webhook":
            if not self.webhook_url.startswith("https://"):
                raise PublishError("Enter a valid Discord webhook URL.")
            return

        if self.mode == "bot":
            if not self.bot_token:
                raise PublishError("Enter a bot token.")
            if not self.channel_id.isdigit():
                raise PublishError("Enter a numeric channel ID.")
            return

        raise PublishError("Choose webhook or bot mode.")

    def send_post(self, post: dict[str, Any]) -> str:
        content = (post.get("content") or "").strip()
        image_path = (post.get("imagePath") or "").strip()
        if not content and not image_path:
            return "Skipped empty post."

        if image_path and not Path(image_path).is_file():
            raise PublishError(f"Image not found: {image_path}")

        payload: dict[str, Any] = {
            "content": content,
            "allowed_mentions": {"parse": []},
        }
        if self.mode == "webhook":
            if self.username:
                payload["username"] = self.username
            if self.avatar_url:
                payload["avatar_url"] = self.avatar_url
            url = self.webhook_url
            headers = {}
        else:
            url = f"{DISCORD_API}/channels/{self.channel_id}/messages"
            headers = {"Authorization": f"Bot {self.bot_token}"}

        self._request_with_rate_limit(url, headers, payload, image_path)
        return "Posted."

    def _request_with_rate_limit(
        self,
        url: str,
        headers: dict[str, str],
        payload: dict[str, Any],
        image_path: str,
    ) -> None:
        for attempt in range(4):
            response = self._post(url, headers, payload, image_path)
            if response.status_code == 429:
                retry_after = response.json().get("retry_after", 1)
                time.sleep(float(retry_after) + 0.25)
                continue
            if 200 <= response.status_code < 300:
                return

            detail = response.text
            try:
                parsed = response.json()
                detail = parsed.get("message") or detail
            except ValueError:
                pass
            raise PublishError(f"Discord returned {response.status_code}: {detail}")

        raise PublishError("Discord rate limit did not clear after several retries.")

    def _post(
        self,
        url: str,
        headers: dict[str, str],
        payload: dict[str, Any],
        image_path: str,
    ) -> requests.Response:
        if not image_path:
            return requests.post(url, headers=headers, json=payload, timeout=30)

        path = Path(image_path)
        mime_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        with path.open("rb") as file_handle:
            files = {
                "files[0]": (path.name, file_handle, mime_type),
            }
            data = {"payload_json": json.dumps(payload)}
            return requests.post(
                url,
                headers=headers,
                data=data,
                files=files,
                timeout=60,
            )


class Api:
    def __init__(self) -> None:
        self._window: webview.Window | None = None

    def choose_images(self) -> list[str]:
        if not self._window:
            return []
        result = self._window.create_file_dialog(
            webview.FileDialog.OPEN,
            allow_multiple=True,
            file_types=("Images (*.png;*.jpg;*.jpeg;*.webp;*.gif)",),
        )
        return list(result or [])

    def image_preview(self, image_path: str) -> dict[str, Any]:
        path = Path((image_path or "").strip())
        if not path.is_file():
            return {"ok": False, "message": "Image file was not found."}

        mime_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        if not mime_type.startswith("image/"):
            return {"ok": False, "message": "Selected file is not an image."}

        try:
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
        except OSError as exc:
            return {"ok": False, "message": f"Could not read image: {exc}"}

        return {
            "ok": True,
            "dataUrl": f"data:{mime_type};base64,{encoded}",
            "name": path.name,
        }

    def clipboard_text(self) -> dict[str, Any]:
        try:
            import tkinter as tk
        except ImportError:
            return {"ok": False, "message": "Clipboard support is not available in this Python install.", "text": ""}

        root = tk.Tk()
        root.withdraw()
        try:
            text = root.clipboard_get()
        except tk.TclError:
            text = ""
        finally:
            root.destroy()
        return {"ok": True, "text": text}

    def save_project(self, data: dict[str, Any]) -> dict[str, Any]:
        if not self._window:
            return {"ok": False, "message": "Window is not ready."}
        result = self._window.create_file_dialog(
            webview.FileDialog.SAVE,
            save_filename="discord-channel-publisher-sequence.json",
            file_types=("JSON (*.json)",),
        )
        if not result:
            return {"ok": False, "message": "Save canceled."}

        path_value = result[0] if isinstance(result, tuple) else result
        path = Path(path_value)
        data = self._without_secrets(data)
        path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        return {"ok": True, "message": f"Saved {path.name}.", "path": str(path)}

    def load_project(self) -> dict[str, Any]:
        if not self._window:
            return {"ok": False, "message": "Window is not ready."}
        result = self._window.create_file_dialog(
            webview.FileDialog.OPEN,
            allow_multiple=False,
            file_types=("JSON (*.json)",),
        )
        if not result:
            return {"ok": False, "message": "Open canceled."}

        path = Path(result[0] if isinstance(result, tuple) else result)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"ok": False, "message": f"Could not load project: {exc}"}
        return {"ok": True, "message": f"Loaded {path.name}.", "data": data}

    def publish(self, data: dict[str, Any]) -> dict[str, Any]:
        config = data.get("config") or {}
        posts = data.get("posts") or []
        delay = max(0, float(config.get("delaySeconds") or 0))
        only_enabled = [post for post in posts if post.get("enabled", True)]

        try:
            client = DiscordClient(config)
            client.validate()
        except PublishError as exc:
            return {"ok": False, "message": str(exc), "results": []}

        results: list[PublishResult] = []
        for position, post in enumerate(only_enabled, start=1):
            try:
                message = client.send_post(post)
                results.append(PublishResult(position, True, message))
                if delay and position < len(only_enabled):
                    time.sleep(delay)
            except PublishError as exc:
                results.append(PublishResult(position, False, str(exc)))
                return {
                    "ok": False,
                    "message": f"Stopped at post {position}.",
                    "results": [result.__dict__ for result in results],
                }

        return {
            "ok": True,
            "message": f"Published {len([r for r in results if r.ok])} post(s).",
            "results": [result.__dict__ for result in results],
        }

    @staticmethod
    def _without_secrets(data: dict[str, Any]) -> dict[str, Any]:
        clean = json.loads(json.dumps(data))
        config = clean.setdefault("config", {})
        config["webhookUrl"] = ""
        config["botToken"] = ""
        return clean


def main() -> None:
    api = Api()
    window = webview.create_window(
        "Discord Channel Publisher",
        str(WEB_DIR / "index.html"),
        js_api=api,
        min_size=(1320, 760),
        width=1500,
        height=900,
    )
    api._window = window
    icon = str(ICON_PATH) if ICON_PATH.is_file() else None
    webview.start(debug=False, icon=icon)


if __name__ == "__main__":
    os.chdir(APP_DIR)
    main()
