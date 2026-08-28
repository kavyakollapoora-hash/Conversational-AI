"""
Astra AI - Models Package
Initializes SQLAlchemy database object and imports all schema models.
"""

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

from .user import User
from .conversation import Conversation
from .message import Message

__all__ = ["db", "User", "Conversation", "Message"]
