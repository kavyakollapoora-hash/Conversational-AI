"""
Astra AI - Conversation Model
Represents a chat conversation/session containing multiple messages.
"""

from datetime import datetime
import uuid
from . import db


class Conversation(db.Model):
    """Conversation entity model."""
    __tablename__ = 'conversations'

    id = db.Column(db.String(64), primary_key=True, default=lambda: f"session_{int(datetime.utcnow().timestamp() * 1000)}_{uuid.uuid4().hex[:5]}")
    user_id = db.Column(db.String(64), db.ForeignKey('users.id', ondelete='CASCADE'), nullable=True)
    title = db.Column(db.String(255), nullable=False, default='New Conversation')
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    messages = db.relationship(
        'Message',
        backref='conversation',
        lazy='selectin',
        cascade='all, delete-orphan',
        order_by='Message.timestamp.asc()'
    )

    def to_dict(self, include_messages=False):
        """Serialize conversation to dictionary format."""
        data = {
            'id': self.id,
            'title': self.title,
            'user_id': self.user_id,
            'created_at': int(self.created_at.timestamp() * 1000) if self.created_at else None,
            'updated_at': int(self.updated_at.timestamp() * 1000) if self.updated_at else None,
            'message_count': len(self.messages) if self.messages else 0
        }
        if include_messages:
            data['messages'] = [m.to_dict() for m in self.messages]
        return data

    def __repr__(self):
        return f"<Conversation {self.id}: '{self.title}'>"
