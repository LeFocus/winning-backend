import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "../components/gameElems";
import { RoomDO } from "../components/room";

const gameApp = new Hono<{ Bindings: Env}>();

gameApp.use("*", cors());

// Create a new game room (Durable Object instance)
// Returns {gameId, roomCode, wsUrl}

gameApp.post('/', async (c) => {
    const gameId = crypto.randomUUID()
    const id = c.env.ROOM_DO.idFromName(gameId)
    const stub = c.env.ROOM_DO.get(id)

    // Ask DO to init itself
    const initRes = await stub.fetch('https://do/init', {method: 'POST'});
    if (!initRes.ok) return c.text('Failed to init room', 500);
    const { roomCode } = await initRes.json<any>()

    return c.json({ gameId, roomCode, wsUrl: `/ws/${gameId}` });
});


// Start the 25 minute timer

gameApp.post('/:id/start', async (c) => {
    const { id:gameId } = c.req.param();
    const id = c.env.ROOM_DO.idFromName(gameId);
    // const stub = c.env.ROOM_DO.get(id);

    // const res = await stub.fetch('https://do/start', { method:"POST" });

    const stub = c.env.ROOM_DO.get(c.env.ROOM_DO.idFromName(gameId));

    const res = await stub.fetch(c.req.raw);

    // Pass through the response so client can see useful info
    return new Response(res.body, {
        status: res.status,
        headers: res.headers,
    });

    return stub.fetch(c.req.raw);

    // Pass throgh status/body so clientside can see useful errors
    return new Response(res.body, { status: res.status, headers: res.headers});
});

// Websocket endpoint - attaches client to DO game room

gameApp.get('/ws/:id', async (c) => {
    if ((c.req.header('Upgrade') || '') !== 'websocket'){
        return c.text('Expected WebSocket', 426);
    }

    const id = c.req.param("id");

    // const pair = new WebSocketPair();
    // const server = pair[0]
    // const client = pair[1]

    // const doID = c.env.ROOM_DO.get(c.env.ROOM_DO.idFromName(id));
    const stub = c.env.ROOM_DO.get(c.env.ROOM_DO.idFromName(id));
    const req = new Request(`https://do/attach`, {
    method: "GET",
    headers: c.req.raw.headers,
    });
    // hand the server end to the DO
    // const req = new Request('https://do/attach', {
    //         method: "GET",
    //         headers: {Upgrade: 'websocket'}
    //     });

    // (req as any).webSocket = server as unknown as WebSocket;

    // await stub.fetch(req)
    // return new Response(null, { status: 101 })
    return stub.fetch(req);
    
})

export default gameApp;