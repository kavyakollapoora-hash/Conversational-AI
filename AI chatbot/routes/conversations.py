"""
Astra AI - Conversations Management Routes
REST APIs for managing conversation sessions and message history in SQLite.
"""

from flask import Blueprint, request, jsonify, Response
from services import ChatService

conversations_bp = Blueprint('conversations', __name__, url_prefix='/api/conversations')


@conversations_bp.route('', methods=['GET'])
def list_conversations():
    """
    Get all conversations.
    Query parameters:
        q / search: Optional filter string
        include_messages: 'true' to embed message lists in single request
    """
    search_query = request.args.get('q') or request.args.get('search')
    include_messages = request.args.get('include_messages', 'false').lower() in ('true', '1')

    conversations = ChatService.get_all_conversations(
        search_query=search_query,
        include_messages=include_messages
    )
    return jsonify({
        'success': True,
        'count': len(conversations),
        'conversations': conversations
    }), 200


@conversations_bp.route('', methods=['POST'])
def create_conversation():
    """
    Create a new conversation session.
    Body JSON:
        title (optional): Initial conversation title
        id (optional): Specific session ID if client-generated
    """
    data = request.get_json(silent=True) or {}
    title = data.get('title', 'New Conversation')
    custom_id = data.get('id')

    conv = ChatService.get_or_create_conversation(conversation_id=custom_id, title=title)
    return jsonify({
        'success': True,
        'conversation': conv.to_dict(include_messages=True)
    }), 201


@conversations_bp.route('/<conversation_id>', methods=['GET'])
def get_conversation(conversation_id):
    """Get a specific conversation and all its messages."""
    conv_data = ChatService.get_conversation_by_id(conversation_id, include_messages=True)
    if not conv_data:
        return jsonify({
            'success': False,
            'error': 'Conversation not found',
            'code': 404
        }), 404

    return jsonify({
        'success': True,
        'conversation': conv_data
    }), 200


@conversations_bp.route('/<conversation_id>', methods=['PUT', 'PATCH'])
def update_conversation(conversation_id):
    """
    Update conversation title or metadata.
    Body JSON:
        title: New title string
    """
    data = request.get_json(silent=True) or {}
    new_title = data.get('title')
    
    if not new_title or not new_title.strip():
        return jsonify({
            'success': False,
            'error': 'Title is required',
            'code': 400
        }), 400

    updated = ChatService.update_conversation(conversation_id, title=new_title.strip())
    if not updated:
        return jsonify({
            'success': False,
            'error': 'Conversation not found',
            'code': 404
        }), 404

    return jsonify({
        'success': True,
        'conversation': updated
    }), 200


@conversations_bp.route('/<conversation_id>', methods=['DELETE'])
def delete_conversation(conversation_id):
    """Delete a conversation and its messages."""
    deleted = ChatService.delete_conversation(conversation_id)
    if not deleted:
        return jsonify({
            'success': False,
            'error': 'Conversation not found',
            'code': 404
        }), 404

    return jsonify({
        'success': True,
        'message': f"Conversation {conversation_id} successfully deleted"
    }), 200


@conversations_bp.route('', methods=['DELETE'])
def clear_all():
    """Clear all conversation records."""
    count = ChatService.clear_all_conversations()
    return jsonify({
        'success': True,
        'message': f"Cleared {count} conversations"
    }), 200


@conversations_bp.route('/<conversation_id>/export', methods=['GET'])
def export_conversation(conversation_id):
    """
    Export a conversation.
    Query parameters:
        format: 'json' or 'markdown' (default 'json')
    """
    export_format = request.args.get('format', 'json').lower()
    exported_data = ChatService.export_conversation_text(conversation_id, export_format=export_format)
    
    if exported_data is None:
        return jsonify({
            'success': False,
            'error': 'Conversation not found',
            'code': 404
        }), 404

    if export_format == 'markdown':
        return Response(
            exported_data,
            mimetype='text/markdown',
            headers={'Content-Disposition': f'attachment; filename=conversation_{conversation_id}.md'}
        )

    return jsonify({
        'success': True,
        'data': exported_data
    }), 200
