"""
Astra AI - NLP & Conversation Pipeline Service
Handles intent classification, token budget estimation, sliding-window context truncation,
and dynamic prompt augmentation.
"""

import re
from typing import List, Dict, Any, Tuple


class NLPService:
    """Natural Language Processing utilities for the Astra AI conversation pipeline."""

    INTENTS = {
        "code_generation": [
            "code", "function", "class", "component", "script", "algorithm",
            "debug", "fix", "refactor", "html", "css", "javascript", "python",
            "sql", "api", "endpoint", "regex", "react", "flask", "vue", "backend", "frontend"
        ],
        "conceptual_explanation": [
            "explain", "what is", "how does", "why does", "concept", "analogy",
            "understand", "difference between", "compare", "simplify", "demystify",
            "quantum", "neural network", "machine learning", "architecture"
        ],
        "creative_ideation": [
            "brainstorm", "idea", "feature", "innovate", "spark", "suggest",
            "direction", "creative", "strategy", "roadmap", "naming", "pitch"
        ],
        "content_refinement": [
            "refine", "polish", "rewrite", "tone", "proofread", "summarize",
            "executive", "proposal", "improve", "clarify", "draft", "edit"
        ],
        "data_analysis": [
            "analyze", "metrics", "data", "table", "benchmark", "statistics",
            "performance", "latency", "throughput", "schema", "query plan"
        ]
    }

    INTENT_SYSTEM_DIRECTIVES = {
        "code_generation": (
            "Provide clean, modular, production-ready code with clear syntax highlighting blocks. "
            "Include brief, high-value explanations focusing on rationale and architecture."
        ),
        "conceptual_explanation": (
            "Break down concepts intuitively using clear mental models, structured headings, "
            "concrete real-world analogies, and comparative Markdown tables."
        ),
        "creative_ideation": (
            "Deliver innovative, structured, actionable feature directions and strategic concepts "
            "with prioritized value propositions."
        ),
        "content_refinement": (
            "Elevate tone, persuasiveness, structure, and executive clarity. "
            "Highlight what was improved and why."
        ),
        "data_analysis": (
            "Present structured breakdowns with markdown tables, key metrics, and step-by-step logic."
        ),
        "general_chat": (
            "Deliver insightful, accurate, and concise assistance with professional formatting."
        )
    }

    @classmethod
    def detect_intent(cls, prompt: str) -> str:
        """
        Classify user prompt into primary intent category.
        
        Args:
            prompt (str): The user query or prompt.
            
        Returns:
            str: Detected intent identifier.
        """
        if not prompt or not isinstance(prompt, str):
            return "general_chat"

        clean_text = prompt.lower()
        words = set(re.findall(r'\b\w+\b', clean_text))

        scores = {intent: 0 for intent in cls.INTENTS}
        for intent, keywords in cls.INTENTS.items():
            for kw in keywords:
                if kw in words or kw in clean_text:
                    scores[intent] += 1

        best_intent = max(scores, key=scores.get)
        return best_intent if scores[best_intent] > 0 else "general_chat"

    @classmethod
    def estimate_tokens(cls, text: str) -> int:
        """
        Estimate token count using 4 characters per token heuristic.
        """
        if not text:
            return 0
        return max(1, len(text) // 4)

    @classmethod
    def truncate_conversation_history(
        cls,
        messages: List[Dict[str, Any]],
        max_context_tokens: int = 12000
    ) -> List[Dict[str, Any]]:
        """
        Sliding-window context management.
        Ensures total tokens in conversation history do not exceed the token budget.
        Always keeps the latest user prompt intact.
        
        Args:
            messages (list): List of message dictionaries [{'role': 'user'|'assistant', 'content': '...'}]
            max_context_tokens (int): Maximum token budget for context history.
            
        Returns:
            list: Truncated list of messages within token budget.
        """
        if not messages:
            return []

        # Always include latest message
        latest = messages[-1]
        latest_tokens = cls.estimate_tokens(latest.get("content", ""))
        
        budget = max_context_tokens - latest_tokens
        if budget <= 0:
            return [latest]

        pruned = []
        accumulated_tokens = 0

        # Walk backwards from second-to-last message
        for msg in reversed(messages[:-1]):
            msg_tokens = cls.estimate_tokens(msg.get("content", ""))
            if accumulated_tokens + msg_tokens > budget:
                break
            pruned.insert(0, msg)
            accumulated_tokens += msg_tokens

        pruned.append(latest)
        return pruned

    @classmethod
    def build_system_prompt(
        cls,
        base_prompt: str,
        persona: str = "general",
        detected_intent: str = "general_chat",
        custom_instructions: str = None
    ) -> str:
        """
        Assemble comprehensive system instruction combining persona and intent directives.
        """
        parts = [base_prompt]

        intent_directive = cls.INTENT_SYSTEM_DIRECTIVES.get(detected_intent)
        if intent_directive:
            parts.append(f"\n[Response Directive]: {intent_directive}")

        if custom_instructions:
            parts.append(f"\n[Custom Instructions]: {custom_instructions.strip()}")

        return "\n".join(parts)
