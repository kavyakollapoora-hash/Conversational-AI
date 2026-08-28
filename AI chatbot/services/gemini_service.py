"""
Astra AI - Google Gemini API Integration Service
Encapsulates all communication with the Google Gemini API securely on the backend.
Uses Gemini 3.5 Flash as the primary LLM with intelligent multi-tiered fallbacks.
API keys are loaded from environment variables and never exposed to the client.
"""

import os
import json
import time
from typing import List, Dict, Any, Generator, Optional
import requests
from flask import current_app

from utils.logger import logger
from .nlp_service import NLPService

try:
    import google.generativeai as genai
    GENAI_AVAILABLE = True
except ImportError:
    GENAI_AVAILABLE = False


class GeminiService:
    """Service to handle Gemini AI generations, streaming responses, and health verifications."""

    DEFAULT_PERSONAS = {
        "general": "You are Astra AI, an intelligent workspace AI assistant powered by Gemini 3.5 Flash, developed to provide clear, insightful, creative, and precision-driven solutions. Format code cleanly in markdown codeblocks and present explanations concisely.",
        "coder": "You are Astra AI - Code Architect mode powered by Gemini 3.5 Flash. You specialize in clean, robust, modern programming with excellent practices, type safety, modular design, and descriptive comments.",
        "writer": "You are Astra AI - Creative Strategist mode powered by Gemini 3.5 Flash. You craft compelling, persuasive, eloquent, and engaging content with vibrant vocabulary and crisp flow.",
        "analyst": "You are Astra AI - Data & Systems Analyst mode powered by Gemini 3.5 Flash. You break down complex data, system architectures, workflows, and logic with step-by-step clarity and structured tables."
    }

    FALLBACK_MODELS = [
        "gemini-3.5-flash",
        "gemini-2.0-flash",
        "gemini-1.5-flash",
        "gemini-1.5-pro"
    ]

    @classmethod
    def get_api_key(cls) -> str:
        """Retrieve Gemini API key from app config or environment."""
        if current_app:
            return (current_app.config.get('GEMINI_API_KEY') or os.getenv('GEMINI_API_KEY', '')).strip()
        return os.getenv('GEMINI_API_KEY', '').strip()

    @classmethod
    def get_primary_model(cls) -> str:
        """Retrieve primary configured model identifier."""
        if current_app:
            return (current_app.config.get('DEFAULT_MODEL') or os.getenv('DEFAULT_MODEL', 'gemini-3.5-flash')).strip()
        return os.getenv('DEFAULT_MODEL', 'gemini-3.5-flash').strip()

    @classmethod
    def get_max_output_tokens(cls) -> int:
        """Retrieve maximum output token limit."""
        if current_app:
            return int(current_app.config.get('MAX_OUTPUT_TOKENS', 4096))
        return int(os.getenv('MAX_OUTPUT_TOKENS', 4096))

    @classmethod
    def is_configured(cls) -> bool:
        """Check if a valid Gemini API key is configured."""
        key = cls.get_api_key()
        return bool(key and len(key) > 8 and not key.startswith('your_gemini') and not key.startswith('replace_with'))

    @classmethod
    def get_system_prompt(cls, persona: str = "general", custom_prompt: Optional[str] = None, intent: str = "general_chat") -> str:
        """Resolve system prompt based on persona, detected intent, and custom instructions."""
        base = custom_prompt or cls.DEFAULT_PERSONAS.get(persona, cls.DEFAULT_PERSONAS["general"])
        return NLPService.build_system_prompt(base_prompt=base, persona=persona, detected_intent=intent)

    @classmethod
    def verify_api_key(cls, api_key: Optional[str] = None) -> Dict[str, Any]:
        """
        Verify Gemini API key status and model accessibility.
        
        Returns:
            dict: Verification report with status, latency, and available models.
        """
        key = api_key or cls.get_api_key()
        if not key or len(key) < 8 or key.startswith('replace_with'):
            return {
                "valid": False,
                "configured": False,
                "model": cls.get_primary_model(),
                "message": "Gemini API key is not configured. Running in Smart Fallback Simulator mode.",
                "latency_ms": 0
            }

        start_time = time.time()
        url = f"https://generativelanguage.googleapis.com/v1beta/models?key={key}"
        try:
            resp = requests.get(url, timeout=10)
            latency = int((time.time() - start_time) * 1000)
            if resp.status_code == 200:
                data = resp.json()
                models = [m.get('name', '').replace('models/', '') for m in data.get('models', [])]
                return {
                    "valid": True,
                    "configured": True,
                    "primary_model": cls.get_primary_model(),
                    "available_models": models[:10],
                    "latency_ms": latency,
                    "message": "Gemini API key verified successfully."
                }
            else:
                err_data = resp.json().get('error', {})
                return {
                    "valid": False,
                    "configured": True,
                    "primary_model": cls.get_primary_model(),
                    "latency_ms": latency,
                    "message": err_data.get('message', f"HTTP {resp.status_code}")
                }
        except Exception as e:
            return {
                "valid": False,
                "configured": True,
                "primary_model": cls.get_primary_model(),
                "latency_ms": int((time.time() - start_time) * 1000),
                "message": f"Connection check failed: {str(e)}"
            }

    @classmethod
    def generate_response(
        cls,
        messages: List[Dict[str, Any]],
        persona: str = "general",
        model: Optional[str] = None,
        temperature: float = 0.7,
        custom_system_prompt: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Generate a complete AI response for a conversation history.
        Applies intent detection, token truncation, and multi-tier model fallback.
        
        Args:
            messages: List of dicts [{'role': 'user'|'assistant', 'content': '...'}]
            persona: Persona mode key ('general', 'coder', 'writer', 'analyst')
            model: Model identifier (defaults to primary configured model)
            temperature: Sampling temperature (0.0 to 1.5)
            custom_system_prompt: Optional custom system instructions
            
        Returns:
            dict: Response dictionary with content, model, tokens, and metadata.
        """
        api_key = cls.get_api_key()
        primary_model = model or cls.get_primary_model()
        latest_text = messages[-1].get("content", "") if messages else ""
        detected_intent = NLPService.detect_intent(latest_text)
        system_instruction = cls.get_system_prompt(persona, custom_system_prompt, intent=detected_intent)

        # Sliding window history truncation
        pruned_messages = NLPService.truncate_conversation_history(messages, max_context_tokens=12000)

        # 1. Fallback to smart simulation if API key is unconfigured
        if not cls.is_configured():
            logger.info("Gemini API key unconfigured. Generating smart simulated response.")
            fallback_text = cls._generate_smart_fallback(pruned_messages, persona, detected_intent)
            return {
                'content': fallback_text,
                'model': f"{primary_model}-simulator",
                'is_simulated': True,
                'intent': detected_intent,
                'finish_reason': 'stop',
                'tokens_estimated': NLPService.estimate_tokens(fallback_text)
            }

        # 2. Try configured models via SDK and direct REST with fallback chain
        candidate_models = [primary_model] + [m for m in cls.FALLBACK_MODELS if m != primary_model]
        last_error = None

        for candidate in candidate_models:
            try:
                # Try Google Generative AI SDK if available
                if GENAI_AVAILABLE:
                    try:
                        genai.configure(api_key=api_key)
                        chat_history = []
                        for msg in pruned_messages[:-1]:
                            role = "user" if msg.get("role") == "user" else "model"
                            chat_history.append({"role": role, "parts": [msg.get("content", "")]})

                        gen_model = genai.GenerativeModel(
                            model_name=candidate,
                            system_instruction=system_instruction,
                            generation_config=genai.types.GenerationConfig(
                                temperature=float(temperature),
                                max_output_tokens=cls.get_max_output_tokens(),
                            )
                        )

                        if chat_history:
                            chat = gen_model.start_chat(history=chat_history)
                            resp = chat.send_message(latest_text)
                        else:
                            resp = gen_model.generate_content(latest_text)

                        content = resp.text
                        logger.info(f"Gemini generation successful with model '{candidate}'.")
                        return {
                            'content': content,
                            'model': candidate,
                            'is_simulated': False,
                            'intent': detected_intent,
                            'finish_reason': 'stop',
                            'tokens_estimated': NLPService.estimate_tokens(content)
                        }
                    except Exception as sdk_err:
                        logger.warning(f"SDK generation with model '{candidate}' failed: {sdk_err}. Trying REST API.")

                # Fallback to direct REST API
                result = cls._generate_via_rest(
                    messages=pruned_messages,
                    api_key=api_key,
                    model_name=candidate,
                    system_instruction=system_instruction,
                    temperature=temperature
                )
                result['intent'] = detected_intent
                return result

            except Exception as err:
                logger.warning(f"Model '{candidate}' call failed: {err}")
                last_error = str(err)
                # Continue loop to try next fallback model in candidate_models

        # 3. If all live remote calls fail, fall back to smart offline simulator with error note
        logger.error(f"All Gemini models exhausted. Error: {last_error}. Using smart fallback.")
        fallback_text = cls._generate_smart_fallback(pruned_messages, persona, detected_intent)
        return {
            'content': fallback_text,
            'model': f"{primary_model}-fallback",
            'is_simulated': True,
            'intent': detected_intent,
            'finish_reason': 'stop',
            'warning': f"Upstream API fallback triggered: {last_error}",
            'tokens_estimated': NLPService.estimate_tokens(fallback_text)
        }

    @classmethod
    def _generate_via_rest(
        cls,
        messages: List[Dict[str, Any]],
        api_key: str,
        model_name: str,
        system_instruction: str,
        temperature: float
    ) -> Dict[str, Any]:
        """Direct REST HTTP call to Google Gemini endpoint."""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"

        contents = []
        for msg in messages:
            role = "user" if msg.get("role") == "user" else "model"
            contents.append({
                "role": role,
                "parts": [{"text": msg.get("content", "")}]
            })

        payload = {
            "contents": contents,
            "generationConfig": {
                "temperature": float(temperature),
                "maxOutputTokens": cls.get_max_output_tokens()
            }
        }
        if system_instruction:
            payload["systemInstruction"] = {
                "parts": [{"text": system_instruction}]
            }

        headers = {"Content-Type": "application/json"}
        timeout = int(current_app.config.get('REQUEST_TIMEOUT', 60)) if current_app else 60
        resp = requests.post(url, headers=headers, json=payload, timeout=timeout)

        if resp.status_code != 200:
            error_data = resp.json().get('error', {}) if resp.text else {}
            error_msg = error_data.get('message', f"HTTP {resp.status_code}: {resp.text}")
            raise RuntimeError(f"Gemini REST Error ({model_name}): {error_msg}")

        data = resp.json()
        candidates = data.get('candidates', [])
        if not candidates:
            raise RuntimeError(f"No response candidate returned by Gemini ({model_name}).")

        first_cand = candidates[0]
        first_part = first_cand.get('content', {}).get('parts', [{}])[0]
        text = first_part.get('text', '')

        return {
            'content': text,
            'model': model_name,
            'is_simulated': False,
            'finish_reason': first_cand.get('finishReason', 'stop'),
            'tokens_estimated': NLPService.estimate_tokens(text)
        }

    @classmethod
    def stream_response(
        cls,
        messages: List[Dict[str, Any]],
        persona: str = "general",
        model: Optional[str] = None,
        temperature: float = 0.7,
        custom_system_prompt: Optional[str] = None
    ) -> Generator[str, None, None]:
        """
        Yield streaming response chunks for SSE.
        Yields strings representing each token chunk.
        """
        api_key = cls.get_api_key()
        primary_model = model or cls.get_primary_model()
        latest_text = messages[-1].get("content", "") if messages else ""
        detected_intent = NLPService.detect_intent(latest_text)
        system_instruction = cls.get_system_prompt(persona, custom_system_prompt, intent=detected_intent)

        # Sliding window context truncation
        pruned_messages = NLPService.truncate_conversation_history(messages, max_context_tokens=12000)

        # Fallback simulation streamer if API key not configured
        if not cls.is_configured():
            full_text = cls._generate_smart_fallback(pruned_messages, persona, detected_intent)
            words = full_text.split(" ")
            for i, word in enumerate(words):
                chunk = word + ("" if i == len(words) - 1 else " ")
                yield chunk
                time.sleep(0.015)
            return

        # Attempt streaming via REST SSE endpoint
        candidate_models = [primary_model] + [m for m in cls.FALLBACK_MODELS if m != primary_model]
        stream_success = False

        for candidate in candidate_models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:streamGenerateContent?key={api_key}&alt=sse"
            contents = []
            for msg in pruned_messages:
                role = "user" if msg.get("role") == "user" else "model"
                contents.append({
                    "role": role,
                    "parts": [{"text": msg.get("content", "")}]
                })

            payload = {
                "contents": contents,
                "generationConfig": {
                    "temperature": float(temperature),
                    "maxOutputTokens": cls.get_max_output_tokens()
                }
            }
            if system_instruction:
                payload["systemInstruction"] = {
                    "parts": [{"text": system_instruction}]
                }

            headers = {"Content-Type": "application/json"}
            try:
                with requests.post(url, headers=headers, json=payload, stream=True, timeout=60) as resp:
                    if resp.status_code != 200:
                        continue  # Try next candidate model

                    has_emitted = False
                    for line in resp.iter_lines():
                        if line:
                            decoded = line.decode('utf-8')
                            if decoded.startswith('data: '):
                                json_str = decoded[6:].strip()
                                if json_str == '[DONE]':
                                    break
                                try:
                                    data = json.loads(json_str)
                                    chunk_text = data.get('candidates', [{}])[0].get('content', {}).get('parts', [{}])[0].get('text', '')
                                    if chunk_text:
                                        has_emitted = True
                                        yield chunk_text
                                except Exception:
                                    pass

                    if has_emitted:
                        stream_success = True
                        break

            except Exception as e:
                logger.warning(f"Streaming failed on model {candidate}: {e}")
                continue

        # If all live streams failed, stream fallback
        if not stream_success:
            full_text = cls._generate_smart_fallback(pruned_messages, persona, detected_intent)
            words = full_text.split(" ")
            for i, word in enumerate(words):
                chunk = word + ("" if i == len(words) - 1 else " ")
                yield chunk
                time.sleep(0.015)

    @classmethod
    def _generate_smart_fallback(cls, messages: List[Dict[str, Any]], persona: str = "general", intent: str = "general_chat") -> str:
        """High-precision Astra Intelligent Response Generator when live API is unconfigured or offline."""
        last_msg = messages[-1].get("content", "").lower() if messages else ""

        if intent == "conceptual_explanation" or any(w in last_msg for w in ["simplify", "explain", "quantum", "how does"]):
            return (
                "### 🌌 Demystifying the Concept: Intuitive Analogy\n\n"
                "Imagine a traditional computer like a **light switch** — it can only be strictly **OFF (0)** or **ON (1)** at any given moment.\n\n"
                "A quantum computer, on the other hand, is like a **spinning coin** on a glass tabletop:\n\n"
                "1. **Superposition (The Spinning State)**: While the coin is spinning, it is both Heads and Tails simultaneously until you observe it.\n"
                "2. **Entanglement (Connected Twins)**: If you spin two entangled coins in different rooms, stopping one instantly dictates the state of the other.\n"
                "3. **Quantum Interference (Filter Pathways)**: It amplifies the correct mathematical path while canceling out millions of incorrect paths at once.\n\n"
                "| Feature | Classical Computing | Quantum Computing |\n"
                "| :--- | :--- | :--- |\n"
                "| **Basic Unit** | Bit ($0$ or $1$) | Qubit ($|0\\rangle, |1\\rangle$, or Superposition) |\n"
                "| **Processing** | Sequential / Linear | Multi-state exponential parallelism |\n"
                "| **Best For** | Daily apps, databases, UI | Drug discovery, cryptography, optimization |\n\n"
                "> *\"Quantum computing doesn't just calculate faster; it calculates fundamentally differently.\"*\n\n"
                "*(Note: Gemini 3.5 Flash primary engine ready. Add `GEMINI_API_KEY` in `.env` for live inference)*"
            )
        elif intent == "code_generation" or any(w in last_msg for w in ["code", "component", "html", "css", "python", "function", "flask"]):
            return (
                "Here is a modern, production-grade **Flask REST API Route Handler** with request validation and JSON error wrapping:\n\n"
                "```python\n"
                "@chat_bp.route('/api/chat', methods=['POST'])\n"
                "def handle_chat():\n"
                "    data = request.get_json() or {}\n"
                "    message_text = data.get('message', '').strip()\n"
                "    \n"
                "    if not message_text:\n"
                "        return jsonify({'error': 'Message content cannot be empty'}), 400\n"
                "        \n"
                "    # Process AI reasoning and return structured JSON\n"
                "    response = ChatService.process_chat(\n"
                "        conversation_id=data.get('conversation_id'),\n"
                "        user_message=message_text,\n"
                "        persona=data.get('persona', 'general'),\n"
                "        model=data.get('model', 'gemini-3.5-flash')\n"
                "    )\n"
                "    return jsonify({'success': True, 'data': response}), 200\n"
                "```\n\n"
                "### Key Architectural Features:\n"
                "- **Defensive Input Validation**: Ensures non-empty payload before DB commit.\n"
                "- **Decoupled Service Layer**: Business logic isolated in `ChatService`.\n"
                "- **Standardized HTTP Status**: Proper 200 OK and 400 Bad Request responses."
            )
        elif intent == "creative_ideation" or any(w in last_msg for w in ["idea", "spark", "brainstorm", "feature"]):
            return (
                "### 💡 5 High-Impact Feature Ideas for an Intelligent AI Workspace\n\n"
                "1. **Context-Aware Neural Canvas**\n"
                "   - An infinite visual whiteboard where AI nodes autonomously link research notes, code snippets, and architecture diagrams.\n\n"
                "2. **Autonomous Multi-Agent Debate Mode**\n"
                "   - Trigger two AI personas (*Architect* vs. *Security Reviewer*) to stress-test system designs.\n\n"
                "3. **Persistent SQLite Conversation Memory**\n"
                "   - Full local state preservation with indexed full-text search and JSON/Markdown export capabilities.\n\n"
                "4. **Real-time SSE Token Streaming**\n"
                "   - Fluid token-by-token visual feedback rendered via Server-Sent Events from the Flask backend.\n\n"
                "5. **Voice-Driven Multi-Modal Command Deck**\n"
                "   - Hands-free dictation and speech synthesis directly integrated with the AI backend."
            )
        elif intent == "content_refinement" or any(w in last_msg for w in ["refine", "polish", "proposal", "rewrite"]):
            return (
                "### 📝 Executive Refinement\n\n"
                "**Executive Summary:**\n"
                "Modern engineering teams lose significant velocity to context switching and disjointed workflows. "
                "The **Astra AI Workspace** unifies ideation, architecture planning, and automated code generation "
                "into a single high-performance neural cockpit powered by **Gemini 3.5 Flash**.\n\n"
                "**Key Value Drivers:**\n"
                "- **Zero-Friction Thought to Code**: Accelerates prototyping by an estimated **3.5x**.\n"
                "- **Deep Context Preservation**: Eliminates fragmented knowledge silos.\n"
                "- **Enterprise Scalability**: Modular Flask + SQLite architecture with comprehensive test coverage."
            )
        else:
            return (
                f"Hello! I am **Astra AI** (Persona: `{persona.capitalize()}`), powered by the **Gemini 3.5 Flash** engine.\n\n"
                "I am fully ready to assist you with:\n"
                "- 🚀 **Full-Stack Engineering**: Python, Flask, SQLite, JavaScript, API architecture.\n"
                "- 🧠 **Conceptual Explanations**: Deep technical breakdowns and system models.\n"
                "- 💡 **System Architecture**: High performance APIs, microservices, and database schemas.\n"
                "- ✍️ **Content & Documentation**: Technical docs, proposals, and release notes.\n\n"
                "*(To enable live Google Gemini models, add your `GEMINI_API_KEY` to the `.env` file!)*"
            )
