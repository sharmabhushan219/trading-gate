#!/bin/bash
echo "🚀 Starting Trade Gate..."

# Start backend
cd /home/b/Desktop/Projects/trade-gate/backend
npx tsx src/index.ts &
BACKEND_PID=$!
echo "✅ Backend started (PID: $BACKEND_PID)"

# Start frontend
cd /home/b/Desktop/Projects/trade-gate/frontend
npm run dev -- --host &
FRONTEND_PID=$!
echo "✅ Frontend started (PID: $FRONTEND_PID)"

echo ""
echo "📊 Trade Gate is running!"
echo "🖥️  Local:   http://localhost:5173"
echo ""
echo "Press Ctrl+C to stop both servers"

trap "kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait
