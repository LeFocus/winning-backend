// game-durable-object.ts
import { DurableObject } from "cloudflare:workers"

interface Player {
  id: string
  number?: number
}

export class GameRoom extends DurableObject {
  players: Player[] = []
  state: 'waiting' | 'playing' | 'finished' = 'waiting'
  gameTimer?: ReturnType<typeof setTimeout>
  // Map WebSocket to player ID
  wsToPlayerId = new Map<WebSocket, string>()

  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env)
    // Set alarm for hibernation wake-up if needed
    this.ctx.blockConcurrencyWhile(async () => {
      this.state = await this.ctx.storage.get('state') || 'waiting'
      this.players = await this.ctx.storage.get('players') || []
    })
  }

  async fetch(request: Request) {
    console.log('🔵 DO fetch called')
    
    // Expect WebSocket upgrade
    const upgradeHeader = request.headers.get('Upgrade')
    if (!upgradeHeader || upgradeHeader !== 'websocket') {
      console.log('❌ No WebSocket upgrade header')
      return new Response('Expected WebSocket', { status: 426 })
    }

    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)

    // Accept the WebSocket - CRITICAL: Do this BEFORE any sends
    this.ctx.acceptWebSocket(server)
    console.log('✅ WebSocket accepted')

    const playerId = crypto.randomUUID()

    // Check if we can add player
    if (this.players.length >= 2 || this.state !== 'waiting') {
      console.log(`❌ Cannot add player. Current: ${this.players.length}, State: ${this.state}`)
      server.send(JSON.stringify({ 
        type: 'error', 
        message: 'Game full or already started' 
      }))
      server.close()
      return new Response(null, { status: 101, webSocket: client })
    }

    // Add player and map WebSocket to player ID
    this.players.push({ id: playerId })
    this.wsToPlayerId.set(server, playerId)
    
    console.log(`✅ Player ${playerId} joined. Total: ${this.players.length}`)

    // Send connected message
    try {
      server.send(JSON.stringify({ 
        type: 'connected', 
        playerId,
        playerCount: this.players.length 
      }))
      console.log('✅ Sent connected message')
    } catch (e) {
      console.error('❌ Failed to send connected message:', e)
    }

    // Start game when 2 players join
    if (this.players.length === 2) {
      console.log('🎮 Two players joined! Starting game in 1 second...')
      setTimeout(() => this.startGame(), 1000)
    }

    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    try {
      // Handle ArrayBuffer
      const messageStr = typeof message === 'string' 
        ? message 
        : new TextDecoder().decode(message)
      
      // Ignore empty messages or pings
      if (!messageStr || messageStr.trim().length === 0) {
        return
      }
      
      const data = JSON.parse(messageStr)
      console.log('📨 Received message:', data)
      
      if (data.type === 'submitNumber') {
        // Get fresh state from storage
        const currentState = await this.ctx.storage.get('state') || this.state
        console.log(`🔍 Current state from storage: ${currentState}, memory: ${this.state}`)
        
        const playerId = this.wsToPlayerId.get(ws)
        const player = this.players.find(p => p.id === playerId)
        
        console.log(`🎯 submitNumber - PlayerId: ${playerId}, Player found: ${!!player}, State: ${currentState}`)
        
        if (player && currentState === 'finished') {
          player.number = data.number
          await this.ctx.storage.put('players', this.players)
          
          console.log(`✅ Player ${player.id} submitted: ${data.number}`)
          console.log(`📊 Submissions: ${this.players.map(p => `${p.id.slice(0,8)}: ${p.number ?? 'pending'}`).join(', ')}`)
          
          // Check if both submitted
          if (this.players.every(p => p.number !== undefined)) {
            console.log('🏆 Both players submitted! Determining winner...')
            this.determineWinner()
          }
        } else {
          console.log(`❌ Cannot submit: player=${!!player}, state=${currentState}`)
        }
      }
    } catch (e) {
      // Silently ignore parse errors from ping/pong frames
      console.log('Ignoring non-JSON message')
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean) {
    const playerId = this.wsToPlayerId.get(ws)
    if (playerId) {
      console.log(`Player ${playerId} disconnected`)
      this.players = this.players.filter(p => p.id !== playerId)
      this.wsToPlayerId.delete(ws)
      
      if (this.gameTimer) {
        clearTimeout(this.gameTimer)
      }
      
      this.broadcast({ type: 'playerLeft' })
    }
  }

  async webSocketError(ws: WebSocket, error: unknown) {
    console.error('WebSocket error:', error)
  }

  broadcast(message: any) {
    const msg = JSON.stringify(message)
    console.log(`Broadcasting: ${message.type}`)
    
    // Get all connected WebSockets from the DO context
    const sockets = this.ctx.getWebSockets()
    
    sockets.forEach((ws, i) => {
      try {
        ws.send(msg)
        console.log(`  ✓ Sent to player ${i + 1}`)
      } catch (e) {
        console.error(`  ✗ Failed to send to player ${i + 1}:`, e)
      }
    })
  }

  startGame() {
    if (this.state !== 'waiting') return

    console.log('\n=== STARTING GAME ===')
    this.state = 'playing'
    this.ctx.storage.put('state', 'playing')
    
    const startTime = Date.now()
    const duration = 10000

    this.broadcast({ 
      type: 'gameStart', 
      startTime,
      duration 
    })

    this.gameTimer = setTimeout(() => {
      console.log('⏰ Timer callback - setting state to finished')
      this.state = 'finished'
      this.ctx.storage.put('state', 'finished')
      console.log('Time is up! State is now:', this.state)
      this.broadcast({ type: 'timesUp' })
    }, duration)
  }

  determineWinner() {
    if (this.players.length !== 2) return

    const [p1, p2] = this.players

    if (p1.number === undefined || p2.number === undefined) return

    let winner: string
    if (p1.number > p2.number) {
      winner = p1.id
    } else if (p2.number > p1.number) {
      winner = p2.id
    } else {
      winner = 'tie'
    }

    this.broadcast({
      type: 'gameOver',
      winner,
      scores: {
        [p1.id]: p1.number,
        [p2.id]: p2.number
      }
    })
  }
}

// ===== WORKER ENTRY POINT =====
// game.ts or index.ts

import { Hono } from 'hono'

const app = new Hono<{ Bindings: { GAME_ROOM: DurableObjectNamespace } }>()

app.get('/', (c) => {
  return c.text('WebSocket Countdown Game Server (Durable Objects)')
})

app.get('/ws/:gameId', async (c) => {
  const gameId = c.req.param('gameId')
  
  // Get the Durable Object stub
  const id = c.env.GAME_ROOM.idFromName(gameId)
  const stub = c.env.GAME_ROOM.get(id)
  
  // Forward the request to the Durable Object
  return stub.fetch(c.req.raw)
})

export default app