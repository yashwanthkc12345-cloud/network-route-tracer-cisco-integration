# Network Route Tracer and Latency Visualizer

East West Institute of Technology · Computer Networks · 2026–27 · Group 27

React frontend (this folder) + FastAPI/Scapy backend (`backend/`) + SQLite history.

## Cisco Packet Tracer module
Design a topology, generate IOS `.cfg` files, run them **by hand** in Packet Tracer, then import the results.
See [CISCO_PACKET_TRACER_GUIDE.md](CISCO_PACKET_TRACER_GUIDE.md), [CISCO_CONFIGURATION_GUIDE.md](CISCO_CONFIGURATION_GUIDE.md),
[SIMULATION_IMPORT_GUIDE.md](SIMULATION_IMPORT_GUIDE.md), [INSTALLATION.md](INSTALLATION.md) and [TESTING.md](TESTING.md).

## Run on Windows

**Once:** install Python 3.10+ (tick "Add to PATH"), Node.js 18+, and [Npcap](https://npcap.com) (keep "WinPcap API-compatible mode" ticked).

**Terminal 1, backend** (Command Prompt opened with *Run as administrator*):
```bat
cd path\to\route-tracer\backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Terminal 2, frontend** (the frontend is the `route-tracer` folder itself):
```bat
cd path\to\route-tracer
npm install
npm run dev
```
Open http://localhost:5173. The header should show **Backend ready**.
In PowerShell, activate with `venv\Scripts\Activate.ps1`.

Linux/macOS: use `source venv/bin/activate`, then `sudo venv/bin/uvicorn app.main:app --port 8000`.

## Settings
- Frontend `.env`: `VITE_API_BASE_URL=http://127.0.0.1:8000` (restart `npm run dev` after changing).
- Backend: defaults work. To change them copy `backend/.env.example` to `backend/.env` and add `--env-file .env` to the uvicorn command.
- **Live backend** (default) sends real probes. **Demo mode** shows labelled sample data and sends nothing.

## Troubleshooting
| Symptom | Fix |
|---|---|
| Backend unreachable | Start terminal 1; check port 8000 is free. |
| Backend lacks packet access / permission error | Install Npcap; run the terminal as Administrator. |
| Every hop times out | Disable VPN; check that `tracert <host>` works; some networks (including college Wi-Fi) block ICMP. |
| Only the last hop answers, or very few hops | A VPN or virtual machine NAT is hiding routers. |
| No IPv6 route | Your network has no IPv6. Use IPv4. |

See `backend/README.md` for the API and `TESTING.md` for test results.
