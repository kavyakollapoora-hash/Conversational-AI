"""
Astra AI - Routes Package
Registers API blueprints and handles global error responses.
"""

from flask import jsonify
from .health import health_bp
from .conversations import conversations_bp
from .chat import chat_bp
from .gemini import gemini_bp


def register_routes(app):
    """Register all API route blueprints with the Flask application."""
    app.register_blueprint(health_bp)
    app.register_blueprint(conversations_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(gemini_bp)

    # Register standard JSON error handlers
    @app.errorhandler(400)
    def bad_request(e):
        return jsonify({
            'success': False,
            'error': 'Bad Request',
            'message': str(e.description if hasattr(e, 'description') else e),
            'code': 400
        }), 400

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({
            'success': False,
            'error': 'Resource Not Found',
            'message': str(e.description if hasattr(e, 'description') else e),
            'code': 404
        }), 404

    @app.errorhandler(405)
    def method_not_allowed(e):
        return jsonify({
            'success': False,
            'error': 'Method Not Allowed',
            'code': 405
        }), 405

    @app.errorhandler(500)
    def internal_server_error(e):
        return jsonify({
            'success': False,
            'error': 'Internal Server Error',
            'message': 'An unexpected server error occurred.',
            'code': 500
        }), 500


__all__ = ["register_routes", "health_bp", "conversations_bp", "chat_bp", "gemini_bp"]
