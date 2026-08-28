"""
Astra AI - Main Flask Application Entry Point
Initializes the Flask server, SQLite database, CORS, routes, and static file serving.
"""

import os
from pathlib import Path
from flask import Flask, send_from_directory
from flask_cors import CORS

from config import get_config
from models import db
from routes import register_routes
from utils.logger import logger

# Base directory
BASE_DIR = Path(__file__).resolve().parent


def create_app(config_name=None):
    """
    Application factory for Astra AI Flask backend.
    """
    app = Flask(
        __name__,
        static_folder=str(BASE_DIR),
        static_url_path=''
    )

    # 1. Load Configuration
    config_cls = get_config(config_name)
    app.config.from_object(config_cls)

    # 2. Configure CORS
    CORS(
        app,
        resources={r"/api/*": {"origins": app.config.get('CORS_ORIGINS', '*')}},
        supports_credentials=True
    )

    # 3. Initialize SQLite Database
    db.init_app(app)
    with app.app_context():
        db.create_all()

    # 4. Register API Blueprints & Error Handlers
    register_routes(app)

    # 5. Serve Frontend Static Assets
    @app.route('/')
    def serve_index():
        """Serve the Astra AI main frontend index.html."""
        return send_from_directory(str(BASE_DIR), 'index.html')

    @app.route('/<path:filename>')
    def serve_static(filename):
        """Serve css, js, assets, or other static files."""
        file_path = BASE_DIR / filename
        if file_path.exists() and file_path.is_file():
            return send_from_directory(str(BASE_DIR), filename)
        # Fallback to index.html for single-page routing
        return send_from_directory(str(BASE_DIR), 'index.html')

    return app


# Application instance for WSGI / CLI runners
app = create_app()

if __name__ == '__main__':
    port = int(os.getenv('PORT', 5000))
    debug = os.getenv('FLASK_DEBUG', '1').lower() in ('1', 'true', 'yes')
    model_name = app.config.get('DEFAULT_MODEL', 'gemini-3.5-flash')
    has_key = bool(app.config.get('GEMINI_API_KEY'))
    print("=" * 65)
    print("🌌 Astra AI Flask Backend Server Starting...")
    print(f"🚀 API Base URL:     http://localhost:{port}/api")
    print(f"🌐 Frontend App:     http://localhost:{port}/")
    print(f"🗄️ Database:         SQLite (astra.db)")
    print(f"🤖 Primary LLM Model: {model_name}")
    print(f"🔑 Gemini API Status: {'Configured & Active' if has_key else 'Simulated Fallback Mode'}")
    print("=" * 65)
    app.run(host='0.0.0.0', port=port, debug=debug)
