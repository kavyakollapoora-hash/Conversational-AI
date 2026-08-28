"""
Astra AI - Chat Service
Manages conversation sessions, message history, and business logic using SQLite.
Integrates GeminiService and NLPService for complete conversation pipeline orchestration.
"""

from datetime import datetime
from typing import List, Dict, Any, Optional
from models import db, Conversation, Message, User
from utils.logger import logger
from .gemini_service import GeminiService
from .nlp_service import NLPService


class ChatService:
    """Business logic service for conversations and messages."""

    @staticmethod
    def get_or_create_conversation(conversation_id: Optional[str] = None, title: str = "New Conversation", user_id: Optional[str] = None) -> Conversation:
        """Find existing conversation or create a new one."""
        if conversation_id:
            conv = Conversation.query.get(conversation_id)
            if conv:
                return conv

        # Create new conversation
        conv = Conversation(
            title=title or "New Conversation",
            user_id=user_id
        )
        if conversation_id:
            conv.id = conversation_id

        db.session.add(conv)
        db.session.commit()
        logger.info(f"Created conversation session {conv.id} ('{conv.title}')")
        return conv

    @staticmethod
    def get_all_conversations(user_id: Optional[str] = None, search_query: Optional[str] = None, include_messages: bool = False) -> List[Dict[str, Any]]:
        """Retrieve all conversations ordered by recent activity, with optional filtering and message embedding."""
        query = Conversation.query

        if user_id:
            query = query.filter_by(user_id=user_id)

        if search_query:
            search = f"%{search_query.strip().lower()}%"
            query = query.filter(
                db.or_(
                    db.func.lower(Conversation.title).like(search),
                    Conversation.messages.any(db.func.lower(Message.content).like(search))
                )
            )

        conversations = query.order_by(Conversation.updated_at.desc()).all()
        return [c.to_dict(include_messages=include_messages) for c in conversations]

    @staticmethod
    def get_conversation_by_id(conversation_id: str, include_messages: bool = True) -> Optional[Dict[str, Any]]:
        """Get a single conversation by ID with its messages."""
        conv = Conversation.query.get(conversation_id)
        if not conv:
            return None
        return conv.to_dict(include_messages=include_messages)

    @staticmethod
    def update_conversation(conversation_id: str, title: Optional[str] = None) -> Optional[Dict[str, Any]]:
        """Update conversation metadata such as title."""
        conv = Conversation.query.get(conversation_id)
        if not conv:
            return None

        if title:
            conv.title = title.strip()
        conv.updated_at = datetime.utcnow()
        db.session.commit()
        return conv.to_dict()

    @staticmethod
    def delete_conversation(conversation_id: str) -> bool:
        """Delete a conversation and all its messages."""
        conv = Conversation.query.get(conversation_id)
        if not conv:
            return False

        db.session.delete(conv)
        db.session.commit()
        logger.info(f"Deleted conversation session {conversation_id}")
        return True

    @staticmethod
    def clear_all_conversations(user_id: Optional[str] = None) -> int:
        """Clear all conversation records."""
        query = Conversation.query
        if user_id:
            query = query.filter_by(user_id=user_id)

        deleted_count = query.delete(synchronize_session=False)
        db.session.commit()
        logger.info(f"Cleared {deleted_count} conversation sessions")
        return deleted_count

    @staticmethod
    def add_message(conversation_id: str, role: str, content: str, model: Optional[str] = None) -> Dict[str, Any]:
        """Add a single message to a conversation."""
        conv = Conversation.query.get(conversation_id)
        if not conv:
            conv = ChatService.get_or_create_conversation(conversation_id)

        msg = Message(
            conversation_id=conv.id,
            role=role,
            content=content,
            model=model or GeminiService.get_primary_model(),
            timestamp=datetime.utcnow()
        )
        db.session.add(msg)
        conv.updated_at = datetime.utcnow()
        db.session.commit()
        return msg.to_dict()

    @staticmethod
    def process_chat(
        conversation_id: Optional[str],
        user_message: str,
        persona: str = "general",
        model: Optional[str] = None,
        temperature: float = 0.7
    ) -> Dict[str, Any]:
        """
        Full conversation pipeline:
        1. Store user message in SQLite
        2. Auto-generate conversational title on first turn
        3. Classify intent via NLPService
        4. Build context & generate AI response via GeminiService
        5. Store AI response in SQLite
        6. Return complete structured payload
        """
        # 1. Retrieve or create session
        conv = ChatService.get_or_create_conversation(conversation_id)

        # 2. Add user message
        user_msg = Message(
            conversation_id=conv.id,
            role="user",
            content=user_message.strip(),
            timestamp=datetime.utcnow()
        )
        db.session.add(user_msg)

        # 3. Auto-generate title if first message
        if not conv.messages or len(conv.messages) == 0 or conv.title == "New Conversation":
            preview = user_message.strip()
            if len(preview) > 36:
                preview = preview[:33] + "..."
            conv.title = preview

        conv.updated_at = datetime.utcnow()
        db.session.commit()

        # 4. Gather conversation history for context
        history_msgs = Message.query.filter_by(conversation_id=conv.id).order_by(Message.timestamp.asc()).all()
        history_payload = [
            {"role": m.role, "content": m.content}
            for m in history_msgs
        ]

        # 5. Call Gemini Service
        ai_result = GeminiService.generate_response(
            messages=history_payload,
            persona=persona,
            model=model,
            temperature=temperature
        )

        ai_content = ai_result.get('content', '')
        ai_model = ai_result.get('model', model or GeminiService.get_primary_model())

        # 6. Save AI message to SQLite
        ai_msg = Message(
            conversation_id=conv.id,
            role="assistant",
            content=ai_content,
            model=ai_model,
            timestamp=datetime.utcnow()
        )
        db.session.add(ai_msg)
        conv.updated_at = datetime.utcnow()
        db.session.commit()

        return {
            'conversation_id': conv.id,
            'conversation_title': conv.title,
            'user_message': user_msg.to_dict(),
            'message': ai_msg.to_dict(),
            'is_simulated': ai_result.get('is_simulated', False),
            'model': ai_model,
            'intent': ai_result.get('intent', 'general_chat'),
            'tokens_estimated': ai_result.get('tokens_estimated', NLPService.estimate_tokens(ai_content))
        }

    @staticmethod
    def export_conversation_text(conversation_id: str, export_format: str = "json") -> Optional[Any]:
        """Export conversation in JSON or Markdown format."""
        conv = Conversation.query.get(conversation_id)
        if not conv:
            return None

        if export_format == "json":
            return conv.to_dict(include_messages=True)
        else:
            # Markdown export
            md = f"# {conv.title}\n\n"
            md += f"*Created: {conv.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}*\n\n---\n\n"
            for m in conv.messages:
                sender = "**User**" if m.role == "user" else f"**Astra AI ({m.model or 'Gemini 3.5 Flash'})**"
                time_str = m.timestamp.strftime('%H:%M:%S') if m.timestamp else ''
                md += f"### {sender} ({time_str})\n\n{m.content}\n\n---\n\n"
            return md
