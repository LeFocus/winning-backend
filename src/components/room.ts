import type { Env, Participant, ClientMessage } from "./gameElems";
import { sha256Hex } from "./crypto";


// Implemented the durable object (room)
export class RoomDO{
    state: DurableObjectState;
    env: Env;

    sockets = new Set<WebSocket>();
    participants: Participant[] = [];
    startedAt?: number;
    revealAt?: number;
    private finalized = false;
    private focusLevels: Record<string, number> = {};

        constructor (state: DurableObjectState, env: Env){
            this.state = state;
            this.env = env;
        }

        async fetch(req: Request){
            const url = new URL(req.url);

            if (url.pathname.endsWith("/attach")){
                console.log('WebSocket attach triggered!');
                const ws = (req as any).webSocket as WebSocket;

                const pair = new WebSocketPair();
                const client = pair[0];
                const server = pair[1];




                server.accept();
                server.addEventListener("message", ev => this.onClientMessage(ws, ev));
                server.addEventListener("close", () => this.sockets.delete(ws));
                this.sockets.add(server);
                this.snapshot(server);
                return new Response(null, {status: 101, webSocket: client});
            }

            if (url.pathname.endsWith("/init") && req.method === "POST"){
                // Making the room code
                const roomCode = Math.random().toString(36).slice(2,6).toUpperCase();
                await this.state.storage.put("roomCode", roomCode);
                
                // Set idle in case no one joins
                await this.state.storage.setAlarm(Date.now() + 15 * 50 * 1000);
                return Response.json({ roomCode });
            }

            if (url.pathname.endsWith("/start") && req.method === "POST"){
                if (this.finalized) return new Response("Game Over", { status:400 })
                if (this.startedAt) return new Response("Already started", { status:409 })
                if (this.participants.length != 2) {
                    return new Response("Need 2 players", { status: 400 });
                }
                this.startedAt = Date.now();
                this.revealAt = this.startedAt + 25 * 60 * 1000 // 20 (+5) mins UZIIII REFERENCE??????
                await this.state.storage.setAlarm(this.revealAt);

                this.broadcast({
                    type: "started",
                    startedAt: this.startedAt,
                    revealAt: this.revealAt,
                    serverNow: Date.now(),
                });
                return Response.json({ ok:true })
            }

            return new Response("Not found", { status:404 });
        }

        private snapshot(ws: WebSocket) {
            const paylaod = {
                type: "snapshot",
                participants: this.participants,
                startedAt: this.startedAt,
                revealAt: this.revealAt,
                serverNow: Date.now(),
            };
            try {
                ws.send(JSON.stringify(paylaod))
            }catch{}
        }

        private broadcast(msg: any) {
            const s = JSON.stringify(msg);
            this.sockets.forEach(ws => {
                try {
                    ws.send(s);
                }catch{}
            });
        
    }

    async alarm() {
        
        if (this.revealAt && !this.finalized) {
            const latest:any = await fetch("https://api.drand.sh/public/latest").then(r => r.json());
            const seed = await sha256Hex(`${this.state.id.toString()}|${latest.randomness}`)

            this.broadcast({
                type: "reveal_seed",
                seed,
                randomnessSource: "drand",
                startedAt: this.startedAt!,
                revealAt: this.revealAt!,
                serverNow: Date.now()
            });


            // End the game
            this.finalized = true;
            await this.state.storage.setAlarm(Date.now() + 5 * 60 * 1000);
            return;
        }


        // Clean up idle rooms
        if (this.sockets.size === 0) {
            this.participants = [];
            this.startedAt = undefined;
            this.revealAt = undefined;
            this.focusLevels = {};
        }
    }

    private onClientMessage = (_ws: WebSocket, ev: MessageEvent):void => {
        let msg: ClientMessage | undefined
        try {msg = JSON.parse(String(ev.data)); } catch {return ;}
        if (!msg) return;

        switch (msg.type ) {
            case "hello": {
                if (this.finalized) {this.broadcast({type: "snapshot", participants: this.participants, startedAt: this.startedAt, revealAt: this.revealAt, serverNow: Date.now(), finalized: true}); return; }        }
                const id = crypto.randomUUID();
                const nickname = (msg.nickname || "Random mf").slice(0, 24);
                this.participants.push({ id, nickname })
                this.broadcast({type: "joined", participants: this.participants})
                return;

            case "score_report": {
               if (this.finalized) {
                const { playerId, focusLevel } = msg;
                if (typeof focusLevel === "number" && focusLevel >= 0 && focusLevel <= 100){
                    this.focusLevels[playerId] = focusLevel;
                    if (Object.keys(this.focusLevels).length === this.participants.length){
                        const winner = Object.entries(this.focusLevels).sort((a,b) =>b[1] - a[1])[0]?.[0] || "";
                        this.broadcast({type: "results", focusLevel: this.focusLevels, winner, finalized: true})
                    }
                }
               }
            }
            }


            



            return;
        }

       
        }          
        
    

