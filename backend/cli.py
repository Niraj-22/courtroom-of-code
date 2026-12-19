"""Put a file on trial from the terminal: uv run python cli.py path/to/file.py --language python"""

import argparse
import json
import logging
import sys
from pathlib import Path

from app.code import CodeError
from app.config import get_settings
from app.llm import GroqLLM
from app.trial import run_trial


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    logging.basicConfig(level=logging.WARNING)
    logging.getLogger("court").setLevel(logging.INFO)
    parser = argparse.ArgumentParser()
    parser.add_argument("file", type=Path)
    parser.add_argument("--language", default="python")
    parser.add_argument("--model")
    args = parser.parse_args()
    settings = get_settings()
    if not settings.groq_api_key:
        sys.exit("The AI key is missing from backend/.env")
    llm = GroqLLM(settings.groq_api_key, args.model or settings.groq_model)
    try:
        for event in run_trial(args.file.read_text(encoding="utf-8"), args.language, llm):
            print(
                f"\n== {event['type']}\n{json.dumps(event['data'], indent=2, ensure_ascii=False)}"
            )
    except CodeError as error:
        sys.exit(error.message)


if __name__ == "__main__":
    main()
