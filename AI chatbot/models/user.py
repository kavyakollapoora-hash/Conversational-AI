"""
Astra AI - User Model
Represents a user account in the system.
"""

from datetime import datetime
import uuid
from . import db


class User(db.Model):
    """User entity model."""
    __tablename__ = 'users'

    id = db.Column(db.String(64), primary_key=True, default=lambda: f"usr_{uuid.uuid4().hex[:12]}")
    username = db.Column(db.String(80), unique=True, nullable=False, default='guest')
    email = db.Column(db.String(120), unique=True, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    conversations = db.relationship(
        'Conversation',
        backref='user',
        lazy='dynamic',
        cascade='all, delete-orphan',
        order_by='desc(Conversation.updated_at)'
    )

    def to_dict(self):
        """Serialize user to dictionary."""
        return {
            'id': self.id,
            'username': self.username,
            'email': self.email,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

    def __repr__(self):
        return f"<User {self.username} ({self.id})>"
