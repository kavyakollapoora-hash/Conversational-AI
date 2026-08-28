"""
Astra AI - Google Gemini API Diagnostics & Verification Routes
Allows verifying API keys, inspecting model configurations, and checking connection health.
"""

from flask import Blueprint, jsonify, request
from services import GeminiService

gemini_bp = Blueprint('gemini', __name__, url_prefix='/api/gemini')


@gemini_bp.route('/verify', methods=['GET', 'POST'])
def verify_gemini():
    """
    Verify Gemini API key status and model accessibility without sending chat messages.
    Optional body JSON:
        api_key (str, optional): Custom key to test
    """
    custom_key = None
    if request.method == 'POST':
        data = request.get_json(silent=True) or {}
        custom_key = data.get('api_key')

    result = GeminiService.verify_api_key(api_key=custom_key)
    status_code = 200 if result.get('valid') else (400 if result.get('configured') else 200)
    return jsonify({
        'success': result.get('valid', False),
        'data': result
    }), status_code


@gemini_bp.route('/models', methods=['GET'])
def list_available_models():
    """
    List configured primary and fallback models.
    """
    return jsonify({
        'success': True,
        'primary_model': GeminiService.get_primary_model(),
        'fallback_models': GeminiService.FALLBACK_MODELS,
        'max_output_tokens': GeminiService.get_max_output_tokens(),
        'api_configured': GeminiService.is_configured()
    }), 200
