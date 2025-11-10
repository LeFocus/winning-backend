// ./routes/game.ts
import { Hono } from 'hono'

const game = new Hono<{ Bindings: { GAME_ROOM: DurableObjectNamespace } }>()

game.get('/', (c) => {
  return c.text('WebSocket Countdown Game Server (Durable Objects)')
})

game.get('/ws/:gameId', async (c) => {
  const gameId = c.req.param('gameId')
  console.log(`[WORKER] 📥 WebSocket request for game: ${gameId}`)
  
  // Check if binding exists
  if (!c.env.GAME_ROOM) {
    console.error('[WORKER] ❌ GAME_ROOM binding not found!')
    return c.text('Server configuration error', 500)
  }
  
  try {
    // Get the Durable Object stub
    const id = c.env.GAME_ROOM.idFromName(gameId)
    const stub = c.env.GAME_ROOM.get(id)
    
    console.log('[WORKER] 📤 Forwarding to Durable Object')
    
    // Forward the request to the Durable Object
    return stub.fetch(c.req.raw)
  } catch (error) {
    console.error('[WORKER] ❌ Error:', error)
    return c.text('Server error', 500)
  }
})

export default game