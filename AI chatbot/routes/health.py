"""
Astra AI - Health Check Route
Provides system health, database connectivity, and Gemini AI status.
"""

from datetime import datetime
from flask import Blueprint, jsonify, current_app
from models import db
from services import GeminiService

health_bp = Blueprint('health', __name__, url_prefix='/api')


@health_bp.route('/health', methods=['GET'])
def health_check():
    """
    Check backend services health.
    Returns:
        JSON with server status, database state, and Gemini integration status.
    """
    # Check Database connectivity
    db_status = "connected"
    try:
        db.session.execute(db.text('SELECT 1'))
    except Exception as e:
        db_status = f"error: {str(e)}"

    # Check Gemini API Key status (without exposing key)
    is_gemini_ready = GeminiService.is_configured()
    primary_model = current_app.config.get('DEFAULT_MODEL', 'gemini-3.5-flash')

    return jsonify({
        "status": "healthy",
        "app": "Astra AI Workspace",
        "version": "2.4.0",
        "database": {
            "type": "SQLite",
            "status": db_status
        },
        "ai_engine": {
            "provider": "Google Gemini",
            "primary_model": primary_model,
            "api_key_configured": is_gemini_ready,
            "max_output_tokens": current_app.config.get('MAX_OUTPUT_TOKENS', 4096),
            "status": "active" if is_gemini_ready else "operating_in_smart_fallback_mode"
        },
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }), 200
