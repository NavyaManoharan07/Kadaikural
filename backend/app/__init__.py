import os
from pathlib import Path

from flask import Flask, jsonify, request


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_mapping(
        DATABASE=os.environ.get(
            "KADAIKURAL_DATABASE",
            str(Path(app.instance_path) / "kadaikural.sqlite"),
        )
    )

    if test_config is not None:
        app.config.update(test_config)
    os.makedirs(Path(app.config["DATABASE"]).parent, exist_ok=True)

    from .db import initialize_database

    initialize_database(app.config["DATABASE"])

    from .routes import api

    app.register_blueprint(api, url_prefix="/api")

    @app.errorhandler(404)
    def handle_not_found(error):
        if request.path.startswith("/api/"):
            return jsonify(
                error={"code": "not_found", "message": "API endpoint not found."}
            ), 404
        return error.get_response()

    return app
