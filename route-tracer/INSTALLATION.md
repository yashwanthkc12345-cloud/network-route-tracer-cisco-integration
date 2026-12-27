# Installation (Windows)

Needed: Python 3.10+, Node.js 18+, [Npcap](https://npcap.com) (for real traceroute only), and Cisco Packet Tracer
(free through Cisco Networking Academy) on the computer where you run the simulation.

**Terminal 1, backend** (Command Prompt, *Run as administrator*):
```bat
cd path\to\route-tracer\backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```
**Terminal 2, frontend:**
```bat
cd path\to\route-tracer
npm install
npm run dev
```
Open http://localhost:5173 and choose **Packet Tracer** in the sidebar.

Linux/macOS: `source venv/bin/activate`; real traceroute needs `sudo venv/bin/uvicorn app.main:app --port 8000`.

## Upgrading from your previous copy
No new Python or npm packages are required. New database tables are created automatically in the same
`traceroute_history.db`; existing trace history is left as it is. Copy your old `.db` file into `backend/`
to keep it.

The Cisco tabs work without Npcap or Administrator rights; only real traceroute needs them.
