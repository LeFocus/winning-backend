import { Context, Hono } from 'hono'
import PocketBase from "pocketbase"
import { logIn, userCreation } from "./components/interfaces"
import authApp from "./routes/auth"
import gameApp from './routes/game'



const app = new Hono()


app.get('/', (c) => {
  return c.text('Hello Worker!')
})

// auth routes
app.route('/auth', authApp)

// Game routes
app.route('/game', gameApp)




export default app
function async(c: any): import("hono/types").H<import("hono/types").BlankEnv, "/login", import("hono/types").BlankInput, any> {
  throw new Error('Function not implemented.');
}

