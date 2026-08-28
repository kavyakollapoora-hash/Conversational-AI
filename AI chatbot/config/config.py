"""
Astra AI - Backend Configuration
Handles environment variables and application settings.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Base directory of the project
BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from .env file
env_path = BASE_DIR / '.env'
load_dotenv(dotenv_path=env_path)


class Config:
    """Base application configuration."""
    SECRET_KEY = os.getenv('SECRET_KEY', 'astra-ai-default-secret-key-2026')
    
    # SQLite Database Configuration
    DATABASE_URL = os.getenv('DATABASE_URL')
    if DATABASE_URL:
        SQLALCHEMY_DATABASE_URI = DATABASE_URL
    else:
        db_path = BASE_DIR / 'astra.db'
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{db_path.as_posix()}"
        
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # Google Gemini API Configuration (Backend-only)
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()
    DEFAULT_MODEL = os.getenv('DEFAULT_MODEL', 'gemini-3.5-flash').strip()
    DEFAULT_TEMPERATURE = float(os.getenv('DEFAULT_TEMPERATURE', 0.7))
    MAX_OUTPUT_TOKENS = int(os.getenv('MAX_OUTPUT_TOKENS', 4096))
    REQUEST_TIMEOUT = int(os.getenv('REQUEST_TIMEOUT', 60))
    
    # Model Fallback Chain
    GEMINI_FALLBACK_MODELS = [
        'gemini-3.5-flash',
        'gemini-2.0-flash',
        'gemini-1.5-flash',
        'gemini-1.5-pro'
    ]
    
    # CORS & Security
    CORS_ORIGINS = os.getenv('CORS_ORIGINS', '*').split(',')
    
    # Server Settings
    PORT = int(os.getenv('PORT', 5000))
    DEBUG = False
    TESTING = False


class DevelopmentConfig(Config):
    """Development environment configuration."""
    DEBUG = True


class ProductionConfig(Config):
    """Production environment configuration."""
    DEBUG = False


class TestingConfig(Config):
    """Testing environment configuration with in-memory SQLite."""
    TESTING = True
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'


def get_config(env_name=None):
    """Retrieve appropriate configuration class based on environment."""
    if not env_name:
        env_name = os.getenv('FLASK_ENV', 'development').lower()
        
    configs = {
        'development': DevelopmentConfig,
        'production': ProductionConfig,
        'testing': TestingConfig
    }
    return configs.get(env_name, DevelopmentConfig)
