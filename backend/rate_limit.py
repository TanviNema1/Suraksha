"""Simple in-memory sliding-window rate limiter for FastAPI endpoints."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import HTTPException, Request, status


class RateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        key = f"{request.url.path}:{client_ip}"
        now = time.monotonic()
        q = self._hits[key]

        while q and now - q[0] > self.window_seconds:
            q.popleft()

        if len(q) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please slow down.",
            )
        q.append(now)


events_rate_limiter = RateLimiter(max_requests=60, window_seconds=60)
heartbeat_rate_limiter = RateLimiter(max_requests=30, window_seconds=60)
auth_rate_limiter = RateLimiter(max_requests=20, window_seconds=60)
