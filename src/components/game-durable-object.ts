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
  console.log('[DO] 📥 fetch() called');

  // Reset stale rooms: players in memory but 0 live sockets
  const connectedSockets = this.ctx.getWebSockets();
  if (this.players.length > 0 && connectedSockets.length === 0) {
    console.log('[DO] 🔄 Resetting stale room');
    this.players = [];
    this.state = 'waiting';
    await this.ctx.storage.put('players', this.players);
    await this.ctx.storage.put('state', this.state);
  }

  console.log(`[DO] - Current player count: ${this.players.length}`);
  console.log(`[DO] - Current state: ${this.state}`);

  // Require WebSocket upgrade
  const upgradeHeader = request.headers.get('Upgrade');
  if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
    console.log('❌ No WebSocket upgrade header');
    return new Response('Expected WebSocket', { status: 426 });
  }

  // ❌ Reject BEFORE upgrading if room is full or not waiting
  if (this.players.length >= 2 || this.state !== 'waiting') {
    console.log(`❌ Rejecting join. players=${this.players.length}, state=${this.state}`);
    return new Response('Game full or already started', { status: 409 });
  }

  // Create pair and accept
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  this.ctx.acceptWebSocket(server);
  console.log('✅ WebSocket accepted');

  const playerId = crypto.randomUUID();

  // Register player
  this.players.push({ id: playerId });
  this.wsToPlayerId.set(server, playerId);
  await this.ctx.storage.put('players', this.players);
  console.log(`✅ Player ${playerId} joined. Total: ${this.players.length}`);

  // Notify only this socket
  try {
    server.send(JSON.stringify({
      type: 'connected',
      playerId,
      playerCount: this.players.length,
    }));
    console.log('✅ Sent connected message');
  } catch (e) {
    console.error('❌ Failed to send connected message:', e);
  }

  // Start game when 2nd player arrives
  if (this.players.length === 2 && this.state === 'waiting') {
    console.log('🎮 Two players joined! Starting game in 1 second...');
    setTimeout(() => this.startGame(), 1000);
  }

  return new Response(null, { status: 101, webSocket: client });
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
    const duration = 1000 * 60 * 25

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
