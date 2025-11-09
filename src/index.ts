import { Context, Hono } from 'hono'
import PocketBase from "pocketbase"
import { logIn, userCreation } from "./components/interfaces"
import authApp from "./routes/auth"
import gameApp from './routes/game'
import { RoomDO } from './components/room'



const app = new Hono()


app.get('/', (c) => {
  return c.text('Hello Worker!')
})

// All the auth routes in /
app.route('/auth', authApp)

app.route('/game', gameApp)






export default app
function async(c: any): import("hono/types").H<import("hono/types").BlankEnv, "/login", import("hono/types").BlankInput, any> {
  throw new Error('Function not implemented.');
}
export { RoomDO };

