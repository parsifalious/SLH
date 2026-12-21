FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt "psycopg[binary]==3.3.10"
COPY server.py teams.py graph_sync.py ./
COPY web web
ENV NO_BROWSER=1 SLH_HOST=0.0.0.0
CMD ["python","server.py"]
