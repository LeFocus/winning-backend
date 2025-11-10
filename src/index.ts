import { Context, Hono } from 'hono'
import { cors } from 'hono/cors'
import PocketBase from "pocketbase"
import { logIn, userCreation } from "./components/interfaces"
import authApp from "./routes/auth"
import game from './routes/game'
import { GameRoom } from './components/game-durable-object'
export { GameRoom }

const app = new Hono()

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}))

app.get('/', (c) => {
  return c.text('Hello Worker!')
})

// auth routes
app.route('/auth', authApp)

// Game routes
app.route('/game', game)


export default app
function async(c: any): import("hono/types").H<import("hono/types").BlankEnv, "/login", import("hono/types").BlankInput, any> {
  throw new Error('Function not implemented.');
}


