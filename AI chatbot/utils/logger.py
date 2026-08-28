"""
Astra AI - Backend Logger
Provides structured logging for requests, Gemini calls, and database operations.
"""

import logging
import sys


def setup_logger(name="astra_ai", level=logging.INFO):
    """Configure and return a structured logger."""
    log = logging.getLogger(name)
    if not log.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            fmt="[%(asctime)s] [%(levelname)s] [%(name)s]: %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S"
        )
        handler.setFormatter(formatter)
        log.addHandler(handler)
        log.setLevel(level)
    return log


logger = setup_logger()
