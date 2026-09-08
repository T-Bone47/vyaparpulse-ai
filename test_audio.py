import urllib.request
import json
import wave
import struct
import io
import urllib.parse
from uuid import uuid4

def test_text(text):
    print(f"\n--- Testing text: '{text}' ---")
    req = urllib.request.Request(
        "http://127.0.0.1:8203/api/voice/text",
        data=json.dumps({"text": text, "confidence": 1.0}).encode(),
        headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req) as response:
            print(json.loads(response.read().decode()))
    except Exception as e:
        print("Error:", e)

print("1. Text extraction tests:")
test_text("two samosas")
test_text("two samosas for 100")
test_text("sell 2 kg tea for 600")
test_text("invalid nonsense that makes no sense")

print("\n2. Audio test:")
try:
    # create a dummy wav file
    wav_io = io.BytesIO()
    with wave.open(wav_io, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        # 1 sec of silence
        for _ in range(16000):
            wf.writeframesraw(struct.pack('<h', 0))
    wav_data = wav_io.getvalue()
    
    # Send as multipart
    boundary = "----WebKitFormBoundary" + uuid4().hex
    body = (
        f"--{boundary}\r\n"
        f"Content-Disposition: form-data; name=\"file\"; filename=\"test.wav\"\r\n"
        f"Content-Type: audio/wav\r\n\r\n"
    ).encode() + wav_data + f"\r\n--{boundary}--\r\n".encode()
    
    req = urllib.request.Request(
        "http://127.0.0.1:8203/api/voice/audio",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
    )
    with urllib.request.urlopen(req) as response:
        print(json.loads(response.read().decode()))
except Exception as e:
    print("Audio Test Error:", e)
