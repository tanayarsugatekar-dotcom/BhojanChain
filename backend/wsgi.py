"""WSGI entry point for hosts such as PythonAnywhere."""
import os
import threading

from a2wsgi import ASGIMiddleware

from main import app, initialize_app

initialize_app()

_wsgi_pid = None
_wsgi_middleware = None
_wsgi_lock = threading.Lock()


def application(environ, start_response):
    global _wsgi_middleware, _wsgi_pid

    pid = os.getpid()
    if _wsgi_pid != pid:
        # uWSGI forks workers after import, so create the event-loop thread in each worker.
        with _wsgi_lock:
            if _wsgi_pid != pid:
                _wsgi_middleware = ASGIMiddleware(app)
                _wsgi_pid = pid

    return _wsgi_middleware(environ, start_response)
