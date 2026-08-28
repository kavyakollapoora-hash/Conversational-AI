"""
Astra AI - Message Model
Represents an individual chat message in a conversation.
"""

from datetime import datetime
import uuid
from . import db


class Message(db.Model):
    """Message entity model."""
    __tablename__ = 'messages'

    id = db.Column(db.String(64), primary_key=True, default=lambda: f"msg_{int(datetime.utcnow().timestamp() * 1000)}_{uuid.uuid4().hex[:5]}")
    conversation_id = db.Column(db.String(64), db.ForeignKey('conversations.id', ondelete='CASCADE'), nullable=False)
    role = db.Column(db.String(20), nullable=False)  # 'user', 'assistant', 'system'
    content = db.Column(db.Text, nullable=False)
    model = db.Column(db.String(80), nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    def to_dict(self):
        """Serialize message to dictionary format matching the Astra frontend."""
        return {
            'id': self.id,
            'conversation_id': self.conversation_id,
            'role': self.role,
            'content': self.content,
            'model': self.model,
            'timestamp': int(self.timestamp.timestamp() * 1000) if self.timestamp else None
        }

    def __repr__(self):
        return f"<Message {self.id} [{self.role}]: {self.content[:24]}...>"
