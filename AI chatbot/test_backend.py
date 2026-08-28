"""
Astra AI - Comprehensive Backend & NLP Test Suite
Validates all REST API endpoints, SQLite models, error handling,
Gemini 3.5 Flash configuration, NLP pipeline, and streaming handlers.
"""

import unittest
import json
from app import create_app
from models import db, Conversation, Message, User
from services import GeminiService, ChatService, NLPService


class AstraBackendTestCase(unittest.TestCase):
    """Test cases for Flask backend APIs, SQLite database, and Gemini integration."""

    def setUp(self):
        """Set up test Flask app with in-memory SQLite database."""
        self.app = create_app('testing')
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

    def tearDown(self):
        """Clean up database after each test."""
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    # 1. Health Check & Diagnostics
    def test_health_check(self):
        """Test GET /api/health returns healthy status and primary model metadata."""
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data['status'], 'healthy')
        self.assertEqual(data['database']['type'], 'SQLite')
        self.assertEqual(data['database']['status'], 'connected')
        self.assertIn('ai_engine', data)
        self.assertEqual(data['ai_engine']['primary_model'], 'gemini-3.5-flash')
        self.assertIn('max_output_tokens', data['ai_engine'])

    def test_gemini_models_endpoint(self):
        """Test GET /api/gemini/models returns primary and fallback models."""
        response = self.client.get('/api/gemini/models')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(data['primary_model'], 'gemini-3.5-flash')
        self.assertIn('gemini-3.5-flash', data['fallback_models'])
        self.assertIn('gemini-2.0-flash', data['fallback_models'])

    def test_gemini_verify_endpoint(self):
        """Test GET /api/gemini/verify reports status cleanly."""
        response = self.client.get('/api/gemini/verify')
        self.assertIn(response.status_code, [200, 400])
        data = response.get_json()
        self.assertIn('success', data)
        self.assertIn('data', data)

    # 2. Conversation CRUD Operations
    def test_create_and_list_conversations(self):
        """Test creating conversations and listing them with and without message embedding."""
        # Initially empty
        res = self.client.get('/api/conversations')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()['count'], 0)

        # Create conversation
        create_res = self.client.post(
            '/api/conversations',
            json={'title': 'Gemini Architecture Planning'}
        )
        self.assertEqual(create_res.status_code, 201)
        conv = create_res.get_json()['conversation']
        self.assertEqual(conv['title'], 'Gemini Architecture Planning')
        conv_id = conv['id']

        # List conversations (standard)
        list_res = self.client.get('/api/conversations')
        self.assertEqual(list_res.status_code, 200)
        data = list_res.get_json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['conversations'][0]['id'], conv_id)

        # List conversations with embedded messages
        list_with_msgs = self.client.get('/api/conversations?include_messages=true')
        self.assertEqual(list_with_msgs.status_code, 200)
        msgs_data = list_with_msgs.get_json()
        self.assertIn('messages', msgs_data['conversations'][0])

    def test_get_and_update_conversation(self):
        """Test GET /api/conversations/<id> and PUT /api/conversations/<id>."""
        create_res = self.client.post('/api/conversations', json={'title': 'Initial Title'})
        conv_id = create_res.get_json()['conversation']['id']

        # Update title
        put_res = self.client.put(f'/api/conversations/{conv_id}', json={'title': 'Updated Title'})
        self.assertEqual(put_res.status_code, 200)
        self.assertEqual(put_res.get_json()['conversation']['title'], 'Updated Title')

        # Retrieve single
        get_res = self.client.get(f'/api/conversations/{conv_id}')
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.get_json()['conversation']['title'], 'Updated Title')

    def test_delete_and_clear_conversations(self):
        """Test deleting a single conversation and clearing all conversations."""
        # Create two conversations
        res1 = self.client.post('/api/conversations', json={'title': 'Conv 1'})
        id1 = res1.get_json()['conversation']['id']
        res2 = self.client.post('/api/conversations', json={'title': 'Conv 2'})
        id2 = res2.get_json()['conversation']['id']

        # Delete one
        del_res = self.client.delete(f'/api/conversations/{id1}')
        self.assertEqual(del_res.status_code, 200)

        # Verify id1 deleted, id2 remains
        self.assertEqual(self.client.get(f'/api/conversations/{id1}').status_code, 404)
        self.assertEqual(self.client.get(f'/api/conversations/{id2}').status_code, 200)

        # Clear all
        clear_res = self.client.delete('/api/conversations')
        self.assertEqual(clear_res.status_code, 200)
        self.assertEqual(self.client.get('/api/conversations').get_json()['count'], 0)

    # 3. Chat & NLP Processing
    def test_chat_message_validation(self):
        """Test POST /api/chat input validation."""
        # Empty body
        res = self.client.post('/api/chat', json={})
        self.assertEqual(res.status_code, 400)

        # Blank whitespace message
        res2 = self.client.post('/api/chat', json={'message': '   '})
        self.assertEqual(res2.status_code, 400)

    def test_chat_message_flow_and_persistence(self):
        """Test sending chat message, intent classification, and SQLite persistence."""
        prompt = "Write a Python function to calculate Fibonacci series"
        response = self.client.post('/api/chat', json={
            'message': prompt,
            'persona': 'coder',
            'model': 'gemini-3.5-flash'
        })
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data['success'])
        self.assertIn('conversation_id', data)
        self.assertEqual(data['user_message']['content'], prompt)
        self.assertIn('content', data['message'])
        self.assertEqual(data['intent'], 'code_generation')

        # Check SQLite persistence
        conv = Conversation.query.get(data['conversation_id'])
        self.assertIsNotNone(conv)
        self.assertEqual(len(conv.messages), 2)
        self.assertEqual(conv.messages[0].role, 'user')
        self.assertEqual(conv.messages[1].role, 'assistant')

    def test_chat_stream_endpoint(self):
        """Test POST /api/chat/stream returns SSE token stream."""
        response = self.client.post('/api/chat/stream', json={
            'message': 'Explain quantum superposition briefly',
            'persona': 'general'
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, 'text/event-stream')
        raw_data = response.data.decode('utf-8')
        self.assertIn('data: ', raw_data)

    # 4. NLP Service Unit Tests
    def test_nlp_intent_detection(self):
        """Test NLPService correctly classifies prompt intents."""
        self.assertEqual(NLPService.detect_intent("Create a React navbar component"), "code_generation")
        self.assertEqual(NLPService.detect_intent("Explain how quantum computing works with an analogy"), "conceptual_explanation")
        self.assertEqual(NLPService.detect_intent("Brainstorm 5 innovative startup features"), "creative_ideation")
        self.assertEqual(NLPService.detect_intent("Please polish and rewrite this executive proposal"), "content_refinement")
        self.assertEqual(NLPService.detect_intent("Analyze the latency metrics from this query plan"), "data_analysis")
        self.assertEqual(NLPService.detect_intent("Hello! How are you today?"), "general_chat")

    def test_nlp_token_estimation_and_truncation(self):
        """Test token estimation and sliding window context truncation."""
        text = "Hello world! This is Astra AI powered by Gemini 3.5 Flash."
        tokens = NLPService.estimate_tokens(text)
        self.assertGreater(tokens, 0)

        # Generate large conversation history
        messages = [
            {"role": "user" if i % 2 == 0 else "assistant", "content": f"Message {i} " + "word " * 50}
            for i in range(20)
        ]
        pruned = NLPService.truncate_conversation_history(messages, max_context_tokens=100)
        self.assertLess(len(pruned), len(messages))
        self.assertEqual(pruned[-1], messages[-1])  # Latest message always preserved

    # 5. Export Capabilities
    def test_export_conversation(self):
        """Test exporting conversation to Markdown and JSON formats."""
        res = self.client.post('/api/chat', json={'message': 'Export test message'})
        conv_id = res.get_json()['conversation_id']

        # JSON export
        exp_json = self.client.get(f'/api/conversations/{conv_id}/export?format=json')
        self.assertEqual(exp_json.status_code, 200)
        self.assertIn('messages', exp_json.get_json()['data'])

        # Markdown export
        exp_md = self.client.get(f'/api/conversations/{conv_id}/export?format=markdown')
        self.assertEqual(exp_md.status_code, 200)
        self.assertIn(b'# Export test message', exp_md.data)
        self.assertIn(b'**User**', exp_md.data)

    # 6. Error Handling & Defensive Input
    def test_error_handlers(self):
        """Test 404 and 405 error responses return standardized JSON."""
        not_found_res = self.client.get('/api/non_existent_route_12345')
        self.assertEqual(not_found_res.status_code, 404)
        data = not_found_res.get_json()
        self.assertFalse(data['success'])
        self.assertEqual(data['code'], 404)

        method_not_allowed = self.client.post('/api/health')
        self.assertEqual(method_not_allowed.status_code, 405)
        data = method_not_allowed.get_json()
        self.assertFalse(data['success'])
        self.assertEqual(data['code'], 405)

    def test_chat_defensive_parameters(self):
        """Test chat endpoint gracefully handles invalid temperature and persona inputs."""
        res = self.client.post('/api/chat', json={
            'message': 'Test query with string temperature',
            'temperature': 'invalid_string_temperature',
            'persona': 'analyst'
        })
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.get_json()['success'])


if __name__ == '__main__':
    unittest.main()

