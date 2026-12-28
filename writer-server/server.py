"""The experimental model that writes a sentence for an emoji-only message (training/writer.py).

Only the model server beside it calls this one, on Docker's internal network; it checks the secret and the
request. Nothing is logged or stored.

POST /yaz  {"messages": [["1F355", "1F3AC"], ...]}  ->  {"sentences": ["...", ...]}
"""

import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import torch
from transformers import AutoTokenizer, MBartForConditionalGeneration

FOLDER = os.environ.get("MODEL_DIR", "/model")
MAX_MESSAGES, MAX_EMOJI, MAX_BYTES = 8, 12, 16_000
# What the model reads for each emoji, saved by training/writer.py beside the weights.
with open(f"{FOLDER}/emoji-input.json", encoding="utf-8") as f:
    INPUT = json.load(f)

torch.set_num_threads(int(os.environ.get("THREADS", "2")))
tokenizer = AutoTokenizer.from_pretrained(FOLDER)
model = MBartForConditionalGeneration.from_pretrained(FOLDER, dtype=torch.float32).eval()
lock = threading.Lock()


@torch.inference_mode()
def write(messages):
    """The same input and settings as write() in training/writer.py."""
    enc = tokenizer(["; ".join(dict.fromkeys(INPUT[i] for i in ids)) for ids in messages], return_tensors="pt", padding=True, truncation=True, max_length=96)
    done = model.generate(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"], max_new_tokens=48, num_beams=4, no_repeat_ngram_size=3)
    return [t.strip() for t in tokenizer.batch_decode(done, skip_special_tokens=True)]


def valid(messages):
    return (
        isinstance(messages, list)
        and 0 < len(messages) <= MAX_MESSAGES
        and all(isinstance(m, list) and 0 < len(m) <= MAX_EMOJI and all(isinstance(i, str) and i in INPUT for i in m) for m in messages)
    )


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, value):
        body = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.reply(200, {"ok": True}) if self.path == "/saglik" else self.reply(404, {"code": "not_found"})

    def do_POST(self):
        size = self.headers.get("Content-Length", "")
        if self.path != "/yaz" or not size.isdecimal() or int(size) > MAX_BYTES:
            return self.reply(400, {"code": "invalid"})
        try:
            messages = json.loads(self.rfile.read(int(size)))["messages"]
        except (ValueError, KeyError, TypeError):
            messages = None
        if not valid(messages):
            return self.reply(400, {"code": "invalid"})
        # One request at a time: parallel runs would only slow each other down.
        with lock:
            sentences = write(messages)
        self.reply(200, {"sentences": sentences})

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    write([["1F355"]])  # The first run is slower.
    print("ready", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8096), Handler).serve_forever()
