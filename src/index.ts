import { Context, Hono } from 'hono'
import PocketBase from "pocketbase"
import { logIn, userCreation } from "./components/interfaces"
import authApp from "./routes/auth"



const app = new Hono()


app.get('/', (c) => {
  return c.text('Hello Worker!')
})

app.route('/auth', authApp)






export default app
function async(c: any): import("hono/types").H<import("hono/types").BlankEnv, "/login", import("hono/types").BlankInput, any> {
  throw new Error('Function not implemented.');
}

