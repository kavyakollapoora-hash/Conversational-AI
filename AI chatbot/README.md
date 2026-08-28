# 🌌 Astra AI — Your Intelligent Workspace

Astra AI is a modern full-stack AI Workspace application built with **Python Flask**, **SQLite**, and **Google Gemini API** (powered by **Gemini 3.5 Flash**), featuring space-themed aesthetics, real-time streaming capabilities, and intelligent conversation memory.

---

## 🚀 Architecture & Tech Stack

- **Backend**: Python Flask, Flask-SQLAlchemy, Flask-CORS, python-dotenv, Google Generative AI
- **Database**: SQLite (`astra.db`) with relational models for Users, Conversations, and Messages
- **AI Engine**: Google Gemini API (`gemini-3.5-flash` primary default) with multi-tiered fallback and smart offline simulation
- **NLP Pipeline**: Intent classification, sliding-window token management, prompt augmentation
- **Frontend**: Vanilla HTML5, CSS3 Glassmorphism, JavaScript ES6 modules
- **Security**: Server-side environment variables for API keys; zero client-side key exposure

---

## 📁 Project Structure

```
├── app.py                     # Flask application factory and server entry point
├── requirements.txt           # Python dependencies
├── .env                       # Environment variables (GEMINI_API_KEY, DEFAULT_MODEL, etc.)
├── .env.example               # Template for environment configuration
├── config/
│   ├── __init__.py
│   └── config.py              # Environment configuration loader
├── models/
│   ├── __init__.py            # SQLAlchemy database initialization
│   ├── user.py                # User account model
│   ├── conversation.py        # Conversation/Chat session model
│   └── message.py             # Message model (user, assistant, system)
├── services/
│   ├── __init__.py
│   ├── gemini_service.py      # Google Gemini 3.5 Flash integration & streaming generator
│   ├── chat_service.py        # Database operations & conversation business logic
│   └── nlp_service.py         # Intent detection & sliding-window context truncation
├── routes/
│   ├── __init__.py            # API blueprint registry & global JSON error handlers
│   ├── health.py              # Health check endpoint (/api/health)
│   ├── gemini.py              # Gemini key verification & model inspection (/api/gemini)
│   ├── conversations.py       # Conversation CRUD endpoints (/api/conversations)
│   └── chat.py                # Chat messaging & SSE streaming (/api/chat)
├── utils/
│   ├── __init__.py
│   └── logger.py              # Structured logging utility
├── test_backend.py            # Automated backend & NLP test suite
├── index.html                 # Main frontend interface
├── css/                       # Stylesheets (glassmorphic space theme)
└── js/                        # Frontend ES6 modules
```

---

## ⚡ Quick Start

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your Google Gemini API key:
```bash
cp .env.example .env
```
Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
DEFAULT_MODEL=gemini-3.5-flash
MAX_OUTPUT_TOKENS=4096
PORT=5000
FLASK_DEBUG=1
```
*(Note: If no API key is set, Astra AI automatically operates in intelligent smart fallback simulation mode!)*

### 3. Run the Flask Server
```bash
python app.py
```

### 4. Open in Browser
Visit **`http://localhost:5000`** in your browser to interact with Astra AI.

---

## 📡 REST API Reference

### Health & Diagnostics
- **`GET /api/health`**: Returns backend, database, and Gemini 3.5 Flash engine status.
- **`GET /api/gemini/models`**: Lists primary and fallback models.
- **`GET /api/gemini/verify`**: Verifies Gemini API key connectivity and latency.

### Chat & AI Responses
- **`POST /api/chat`**
  - Standard JSON endpoint for sending messages and receiving AI responses.
  - **Body**:
    ```json
    {
      "message": "Explain quantum computing",
      "conversation_id": "session_12345",
      "persona": "general",
      "model": "gemini-3.5-flash",
      "temperature": 0.7
    }
    ```
- **`POST /api/chat/stream`**
  - Real-time Server-Sent Events (SSE) streaming endpoint chunk-by-chunk.

### Conversations Management
- **`GET /api/conversations`**: List all conversations (supports `?q=search_term` and `?include_messages=true`).
- **`POST /api/conversations`**: Create a new conversation session (`{"title": "..."}`).
- **`GET /api/conversations/<id>`**: Retrieve conversation history and all messages.
- **`PUT /api/conversations/<id>`**: Rename/update conversation title (`{"title": "..."}`).
- **`DELETE /api/conversations/<id>`**: Delete conversation and its messages from SQLite.
- **`DELETE /api/conversations`**: Clear all conversations.
- **`GET /api/conversations/<id>/export?format=json|markdown`**: Export conversation.

---

## 🧪 Running Tests

Run the automated backend test suite:
```bash
python -m unittest test_backend.py
```
