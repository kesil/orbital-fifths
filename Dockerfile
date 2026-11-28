FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

RUN useradd -r -u 10001 -m appuser
WORKDIR /app

COPY --chown=10001:10001 index.html server.py ./
COPY --chown=10001:10001 css ./css
COPY --chown=10001:10001 js ./js

USER 10001
EXPOSE 8080

CMD ["python", "server.py", "--no-browser"]
