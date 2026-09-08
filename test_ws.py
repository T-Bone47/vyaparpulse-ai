import asyncio
import websockets
import json

async def test_ws():
    uri = "ws://127.0.0.1:8203/ws/audio"
    async with websockets.connect(uri) as websocket:
        # Check initial hello
        response = await websocket.recv()
        print("Hello response:", response)
        
        # Send listen
        await websocket.send(json.dumps({"action": "listen", "seconds": 1}))
        
        while True:
            response = await websocket.recv()
            print("Received:", response)
            data = json.loads(response)
            if data.get("type") in ["result", "ignored", "error"]:
                break

asyncio.run(test_ws())
