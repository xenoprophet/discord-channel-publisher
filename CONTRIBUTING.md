# Contributing

Thanks for helping improve Discord Channel Publisher.

## Development Setup

1. Install Python 3.10 or newer.
2. Create and activate a virtual environment.
3. Install dependencies:

```sh
pip install -r requirements.txt
```

4. Run the app:

```sh
python app.py
```

Windows users can also run `start_gui.bat`. Linux users can run `start_gui.sh`.

## Pull Requests

- Keep changes focused and easy to review.
- Match the existing Python, HTML, CSS, and JavaScript style.
- Update `README.md` when behavior, setup, or user-facing labels change.
- Avoid committing secrets, webhook URLs, bot tokens, or generated virtual environments.

## Checks

Before opening a pull request, run:

```sh
python -m py_compile app.py
node --check web/app.js
```
