# Security Policy

## Supported Versions

This project is developed as a small desktop utility. Security fixes are handled on the latest version of the main branch.

## Reporting a Vulnerability

Please do not open public issues for secrets, token handling problems, or vulnerabilities that could expose private channel data.

To report a security issue, contact the project maintainer privately with:

- A short description of the issue.
- Steps to reproduce it.
- Any affected files or versions.
- Whether a webhook URL, bot token, or project file could be exposed.

## Secret Handling

Discord Channel Publisher does not save webhook URLs or bot tokens in project files. Treat project files with care anyway, because they may contain message content and local image paths.
