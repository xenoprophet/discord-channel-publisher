# Discord Channel Publisher

<p align="center">
  <img src="docs/banner.png" alt="Discord Channel Publisher" width="900">
</p>

<p align="center">
  Build ordered channel posts with text, images, previews, and one-click publishing to Discord.
</p>

<p align="center">
  <img alt="Python" src="https://img.shields.io/badge/python-3.10%2B-blue">
  <img alt="UI" src="https://img.shields.io/badge/ui-pywebview-black">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-lightgrey">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
</p>

<p align="center">
  <a href="#overview">Overview</a> -
  <a href="#what-it-does">What It Does</a> -
  <a href="#features">Features</a> -
  <a href="#installation">Installation</a> -
  <a href="#usage">Usage</a> -
  <a href="#license">License</a>
</p>

## Overview

Discord Channel Publisher is a small pywebview desktop app for building, previewing, and publishing ordered channel posts without replaying requests in Bruno, calling an API by hand, or using a complicated CLI. It is designed for posts that need to be sent as a clean sequence, especially when each image needs to publish as its own message.

The goal is to make channel publishing approachable for anyone. You do not need to be a programmer, know command-line tools, or understand webhook request formats. Build the post sequence visually, preview it, and publish when it looks right.

<p align="center">
  <img src="docs/screenshot.png" alt="Discord Channel Publisher app screenshot" width="900">
</p>

## What It Does

Discord Channel Publisher lets you build a queue of channel posts and publish them in order. Each card in the editor becomes one Discord message, so you can mix text-only posts, image-only posts, and posts with both text and images.

It is useful for server rules, welcome screens, announcement layouts, information channels, and any channel content that needs to be rebuilt or published as a clean sequence.

## Features

- Ordered post editor with top-to-bottom publishing.
- Live channel preview.
- Webhook and bot publishing modes.
- Image attachments per post.
- Bulk image post creation from the File menu.
- Draggable splitter between the post editor and preview.
- Text Format guide for common markdown patterns.
- Right-click Paste menu for editable fields.
- Save and load project files.
- Optional delay between posts.
- Include checkbox to skip posts without deleting them.

## Installation

### Windows

Double-click `start_gui.bat`, or run:

```powershell
.\start_gui.bat
```

### Linux

Run:

```sh
chmod +x start_gui.sh
./start_gui.sh
```

Both launchers create `.venv`, install dependencies from `requirements.txt`, and start the GUI.

## Usage

1. Choose **Webhook** or **Bot** mode.
2. Enter the required connection details.
3. Add posts, attach images, and arrange the order.
4. Use **Text Format** for markdown examples.
5. Check the channel preview.
6. Click **Publish**.

Each included post card becomes one message. The card-level **Attach** button adds an image to that specific post. The File menu's **Add Images** command creates one new post per selected image.

Saved projects default to `discord-channel-publisher-sequence.json`.

## Publishing Modes

- **Webhook mode** uses a webhook URL, with optional display name and avatar URL.
- **Bot mode** uses a bot token plus a target channel ID.

## UI Theme

The interface uses a dark, shadcn-inspired black and white theme:

- Background: `#09090b`
- Surface: `#0f0f11`
- Raised surface: `#18181b`
- Border: `#27272a`
- Text/primary action: `#fafafa`
- Muted text: `#a1a1aa`

## App Icon

The desktop window uses `assets/app.ico` as its titlebar icon when supported by the pywebview backend. Replace that file with your own `.ico` logo to customize the titlebar icon. For the current theme, a simple black background with a white mark works best.

## Notes

- Secrets are kept in the running app state and are not saved in project files.
- Project files save the post sequence, image paths, message text, delay, and selected mode.
- Discord rate limits are respected when Discord returns a retry delay.

## License

This project is licensed under the MIT license. See [LICENSE](LICENSE) for details.
