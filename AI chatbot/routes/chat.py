"""
Astra AI - Chat Message & AI Response Routes
Provides standard JSON AI responses and real-time streaming endpoints.
"""

import json
from flask import Blueprint, request, jsonify, Response, stream_with_context
from services import ChatService, GeminiService, NLPService
from models import db, Message, Conversation
from utils.logger import logger

chat_bp = Blueprint('chat', __name__, url_prefix='/api/chat')


@chat_bp.route('', methods=['POST'])
def send_chat_message():
    """
    Send a message to the AI chatbot and receive a structured JSON response.
    
    Request JSON Body:
        message (str, required): The user's prompt text
        conversation_id (str, optional): Target session ID (auto-created if missing)
        persona (str, optional): 'general', 'coder', 'writer', 'analyst'
        model (str, optional): Gemini model to use (default: 'gemini-3.5-flash')
        temperature (float, optional): Sampling temperature (default 0.7)
    """
    data = request.get_json(silent=True)
    if not data:
        return jsonify({
            'success': False,
            'error': 'Invalid JSON request body',
            'code': 400
        }), 400

    user_message = data.get('message')
    if not user_message or not isinstance(user_message, str) or not user_message.strip():
        return jsonify({
            'success': False,
            'error': 'Field "message" is required and cannot be empty',
            'code': 400
        }), 400

    conversation_id = data.get('conversation_id')
    persona = data.get('persona', 'general')
    model = data.get('model')
    try:
        temperature = float(data.get('temperature', 0.7))
    except (ValueError, TypeError):
        temperature = 0.7

    try:
        result = ChatService.process_chat(
            conversation_id=conversation_id,
            user_message=user_message,
            persona=persona,
            model=model,
            temperature=temperature
        )

        return jsonify({
            'success': True,
            'conversation_id': result['conversation_id'],
            'conversation_title': result['conversation_title'],
            'message': result['message'],
            'user_message': result['user_message'],
            'model': result['model'],
            'intent': result.get('intent', 'general_chat'),
            'tokens_estimated': result.get('tokens_estimated', 0),
            'is_simulated': result['is_simulated']
        }), 200

    except Exception as e:
        db.session.rollback()
        logger.error(f"Error in send_chat_message: {e}")
        return jsonify({
            'success': False,
            'error': str(e),
            'code': 500
        }), 500


@chat_bp.route('/stream', methods=['POST'])
def stream_chat_message():
    """
    Stream AI tokens chunk-by-chunk using Server-Sent Events (SSE).
    
    Request JSON Body:
        message (str, required): The prompt text
        conversation_id (str, optional): Session ID
        persona (str, optional): Persona key
        model (str, optional): Model identifier (default: 'gemini-3.5-flash')
        temperature (float, optional): Sampling temperature
    """
    data = request.get_json(silent=True)
    if not data or not data.get('message', '').strip():
        return jsonify({'error': 'Message cannot be empty', 'code': 400}), 400

    user_message = data.get('message').strip()
    conversation_id = data.get('conversation_id')
    persona = data.get('persona', 'general')
    model = data.get('model')
    try:
        temperature = float(data.get('temperature', 0.7))
    except (ValueError, TypeError):
        temperature = 0.7

    # Initialize / retrieve conversation
    conv = ChatService.get_or_create_conversation(conversation_id)
    ChatService.add_message(conv.id, role="user", content=user_message)

    # Auto title if first message
    if len(conv.messages) <= 1 or conv.title == "New Conversation":
        preview = user_message[:33] + "..." if len(user_message) > 36 else user_message
        ChatService.update_conversation(conv.id, title=preview)

    # Build context
    history_msgs = Message.query.filter_by(conversation_id=conv.id).order_by(Message.timestamp.asc()).all()
    history_payload = [{"role": m.role, "content": m.content} for m in history_msgs]

    def generate_sse():
        accumulated_text = []
        try:
            for chunk in GeminiService.stream_response(
                messages=history_payload,
                persona=persona,
                model=model,
                temperature=temperature
            ):
                accumulated_text.append(chunk)
                payload = json.dumps({"chunk": chunk, "conversation_id": conv.id})
                yield f"data: {payload}\n\n"

            # Save full AI response to database
            full_response = "".join(accumulated_text)
            if full_response:
                ChatService.add_message(
                    conv.id,
                    role="assistant",
                    content=full_response,
                    model=model or GeminiService.get_primary_model()
                )

            yield f"data: [DONE]\n\n"
        except Exception as err:
            logger.error(f"Streaming generation error: {err}")
            err_payload = json.dumps({"error": str(err)})
            yield f"data: {err_payload}\n\n"

    return Response(
        stream_with_context(generate_sse()),
        mimetype='text/event-stream',
        headers={
            'Cache-Control': 'no-cache',
            'X-Accel-Buffering': 'no',
            'Connection': 'keep-alive'
        }
    )
