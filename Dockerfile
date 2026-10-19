# The Python side of the project: the API and the data and model scripts.
# Used by compose.yaml, which mounts the project folder over /app, so the code is the one on the host.
# See Doc/docker.md.

FROM python:3.12-slim

# No .pyc files in the mounted project folder, logs printed at once,
# and charts saved to files: there is no screen in a container.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLBACKEND=Agg

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
